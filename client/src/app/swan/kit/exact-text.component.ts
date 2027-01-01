/*
 * Author: Claude Opus 5.6; finding (Ctrl+F) and a few words changed in place (put) by Claude Mythos 5.2
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: The one text box for text that has to be exact: no spelling, no corrections, a history of its own, places with a
 *          colour behind them, and the places the operator picks. It is a real textarea, so typing, Undo, the clipboard and the
 *          right-click menu of electron/edit-menu.cjs work. The element around it scrolls, and a layer behind it holds the
 *          same text in the same font for the colours and for measuring. A read-only text that is a drawn code is drawn.
 *          Line endings: a textarea holds "\n" only, so the app's own text is left alone until the operator types. After
 *          that its carriage returns are gone.
 *          Finding: Ctrl+F in a box opens its own find bar, also in a read-only one. Every place with the words gets a colour,
 *          the lit one is selected and brought into view, Ctrl+G and F3 go on and with Shift back, Escape closes. The words
 *          looked for last are offered in every box.
 *          Whoever draws something around a box can change a few words in it with put(), as if they had been typed.
 *          Size and space are set from outside with --swan-box-size (13px) and --swan-box-pad (8px above and below).
 * SRP/DRY check: Pass - ExactTextView.swift. Counting and finding are text-places.ts, putting text in is typing.ts, codes are
 *          block-code, the bar is find-bar.component.ts.
 */
import { Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { outputFromObservable } from '@angular/core/rxjs-interop';
import { Subject } from 'rxjs';
import type { TextPick, TextPlace, TextTint } from '../contracts';
import { BlockCodeComponent } from './block-code.component';
import { isBlockCode } from './block-shapes';
import { FindBarComponent, findKeyOf } from './find-bar.component';
import { asShown, editsAsShown, findPlaces, movedBy, placeFrom, placeInModel, tintPieces, toModel, toShown, type TextEdit } from './text-places';
import { focusNext, replaceAll, typeInto } from './typing';

/** How far beside a line a click still counts as on it. */
const NEAR = 4;
/** Behind every place that was found, and behind the lit one. */
const FOUND = 'color-mix(in srgb, var(--swan-pending) 26%, transparent)';
const FOUND_LIT = 'color-mix(in srgb, var(--swan-lit) 48%, transparent)';
/** With more places than this only the lit one gets a colour: the count still says how many there are. */
const MOST_COLOURED = 2000;
/** Room kept above and below a found place when it is brought into view, so the bar in the corner does not lie on it. */
const ABOVE_FOUND = 44, BELOW_FOUND = 8;
/** A box lower than this has its bar underneath, and no room to give away. */
const ROOMY = 120;
/** The words looked for last, in whichever box: the next bar that opens begins with them, as the Mac's find bars share theirs. */
let lastSought = '';

@Component({
  selector: 'swan-exact-text',
  imports: [BlockCodeComponent, FindBarComponent],
  host: { '[class.fits]': 'tallest() !== undefined', '[style.max-height.px]': 'tallest() ?? null', '[class.plain]': "font() === 'plain'", '[class.code]': 'isCode()' },
  template: `
    @if (isCode()) {
      <swan-block-code [text]="text()" />
    } @else {
      <div #layer class="layer" aria-hidden="true" [dir]="direction()">@for (piece of pieces(); track $index) {<span [style.background-color]="piece.colour">{{ piece.text }}</span>}</div>
      <textarea #box rows="1" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" [dir]="direction()" [readOnly]="!editable()"
        [class.picking]="picking()" [placeholder]="placeholder()" [attr.aria-label]="boxName()" [attr.data-swan-box]="boxName()"
        (input)="typed($event)" (keydown)="keyed($event)" (pointerdown)="pressed($event)" (select)="selected()"
        (compositionstart)="composing = true" (compositionend)="composed()" (paste)="pasted($event)" (dragover)="over($event)" (drop)="dropped($event)"></textarea>
      @if (finding()) {
        <swan-find-bar [anchor]="host" [boxName]="boxName()" [words]="sought()" [found]="hits().length" [lit]="litAt()"
          (wordsChange)="seek($event)" (step)="stepTo($event)" (closed)="closeFind()" />
      }
    }
  `,
  styles: `
    :host { display: grid; flex: 1 1 auto; grid-template-columns: minmax(0, 1fr); width: 100%; height: 100%; min-width: 0; min-height: 0; overflow: hidden auto; background: var(--swan-text-box); }
    :host(.fits) { flex: none; height: auto; }
    :host:has(textarea:focus-visible) { outline: 2px solid var(--swan-control); outline-offset: -2px; }
    .layer, textarea { grid-area: 1 / 1; align-self: stretch; width: 100%; min-width: 0; margin: 0; padding: var(--swan-box-pad, 8px) 6px; border: 0; font: var(--swan-box-size, 13px)/1.3 var(--swan-mono);
      font-variant-ligatures: none; letter-spacing: normal; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 4; }
    :host(.plain) .layer, :host(.plain) textarea { font-family: var(--swan-letters); }
    .layer { color: transparent; pointer-events: none; }
    textarea { position: relative; field-sizing: content; resize: none; overflow: hidden; outline: none; background: none; color: var(--swan-text); }
    textarea:focus-visible { outline: none; }
    textarea.picking::selection { background: color-mix(in srgb, var(--swan-lit) 40%, transparent); }
    :host(.code) { grid-template-rows: minmax(0, 1fr); overflow: hidden; }
  `,
})
export class ExactTextComponent {
  readonly text = input.required<string>();
  readonly boxName = input.required<string>();
  readonly editable = input(true);
  readonly font = input<'mono' | 'plain'>('mono');
  readonly singleLine = input(false);
  readonly rightToLeft = input(false);
  readonly tallest = input<number>();
  readonly opensAt = input<TextPlace | null>(null);
  readonly tints = input<TextTint[]>();
  readonly placeholder = input('');
  /** Whether somebody waits for Return. Left out it is found out by itself; swan-growing-text passes on what it knows. */
  readonly returnIsHeard = input<boolean>();
  /** The same for dropped files. */
  readonly filesAreHeard = input<boolean>();

  readonly textChange = output<string>();
  readonly pick = output<TextPick>();
  // Made from subjects, because these three do something else while nobody listens.
  private readonly enters = new Subject<void>();
  private readonly pictureDrops = new Subject<File[]>();
  private readonly fileDrops = new Subject<File[]>();
  readonly enter = outputFromObservable(this.enters);
  readonly pictures = outputFromObservable(this.pictureDrops);
  readonly files = outputFromObservable(this.fileDrops);

  protected readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly box = viewChild<ElementRef<HTMLTextAreaElement>>('box');
  private readonly layer = viewChild<ElementRef<HTMLElement>>('layer');
  protected readonly isCode = computed(() => !this.editable() && isBlockCode(this.text()));
  protected readonly direction = computed(() => (this.rightToLeft() ? 'rtl' : 'auto'));
  /** The find bar is open over this box. */
  protected readonly finding = signal(false);
  /** The words looked for. */
  protected readonly sought = signal('');
  protected readonly hits = computed(() => (this.finding() ? findPlaces(this.text(), this.sought()) : []));
  private readonly hitAt = signal(0);
  /** Which place is lit, or -1. The text can change under the open bar, so the number is held to what is there now. */
  protected readonly litAt = computed(() => Math.min(this.hitAt(), this.hits().length - 1));
  private readonly foundTints = computed<TextTint[]>(() => {
    const hits = this.hits(), lit = hits[this.litAt()];
    if (!lit) return [];
    return [...(hits.length > MOST_COLOURED ? [] : hits.map(hit => ({ ...hit, colour: FOUND }))), { ...lit, colour: FOUND_LIT }];
  });
  private readonly bar = viewChild(FindBarComponent);
  /** The screen's own tints, and over them what was found. */
  protected readonly pieces = computed(() => {
    const tints = [...this.tints() ?? [], ...this.foundTints()];
    return tints.length ? tintPieces(this.text(), tints) : [];
  });
  /** What is selected here is what is lit, so it has that colour. */
  protected readonly picking = computed(() => this.editable() && this.tints() !== undefined);
  protected composing = false;

  /** The textarea that has a text already. Another one is filled without Undo. */
  private filled: HTMLTextAreaElement | null = null;
  private replacing = false;
  /** The mouse button is down. The places are final only when it is up again. */
  private tracking = false;
  /** Since the last pick something was typed, or nothing was picked yet. */
  private typing = false;
  /** Undo and Redo leave text selected that nobody picked. */
  private undoing = false;
  private last = '';

  constructor() {
    effect(() => {
      const text = this.text(), box = this.box()?.nativeElement;
      if (box) untracked(() => this.show(text, box));
    });
    effect(() => {
      const place = this.opensAt(), box = this.box()?.nativeElement;
      // After drawing, because a box without a size has nothing to scroll.
      if (place && box) afterNextRender({ read: () => this.goTo(place, box) }, { injector: this.injector });
    });
    // A box that sends is the one you are about to type in.
    afterNextRender(() => { if (this.hearsReturn && this.editable()) this.focus(); });
  }

  focus(): void { this.box()?.nativeElement.focus(); }

  private get hearsReturn(): boolean { return this.returnIsHeard() ?? this.enters.observed; }

  // ── The app's text into the box ──

  private show(text: string, box: HTMLTextAreaElement): void {
    const shown = asShown(text), before = box.value;
    // Never while a letter is half typed; composed() looks again.
    if (this.composing || before === shown && this.filled === box) return;
    const isFirst = this.filled !== box;
    this.filled = box;
    this.last = '';
    if (isFirst || !this.editable() || !this.host.getClientRects().length) {
      box.value = shown;
      if (isFirst) box.setSelectionRange(0, 0);
      return;
    }
    this.replacing = true;
    replaceAll(box, shown);
    this.replacing = false;
    if (this.singleLine()) return;
    // The first new letter at the top when the text only got longer, or else the beginning.
    const start = shown.startsWith(before) ? before.length : 0;
    const caret = start ? shown.length : 0;
    box.setSelectionRange(caret, caret);
    this.scrollTo(start, shown);
  }

  private goTo(place: TextPlace, box: HTMLTextAreaElement): void {
    const text = this.text(), start = toShown(text, place.start), end = toShown(text, place.start + place.length);
    this.last = `${start}-${end}`;
    box.setSelectionRange(start, end);
    this.scrollTo(start, asShown(text));
  }

  /**
   * Puts other words in some places of the text, as if they had been typed: the cursor stays where it was, Undo takes all of it
   * back in one step, and the box hands the new text on once, as it does for typing. Places count in the app's text, as they do
   * everywhere here. False when the box did not take it: it is read-only or not on the screen, a letter is half typed, it does not
   * show the app's text at this moment, or the places lie outside the text or over each other. Reach.put in ExactTextView.swift.
   */
  put(edits: readonly TextEdit[]): boolean {
    const box = this.box()?.nativeElement, text = this.text();
    if (!box || !this.editable() || this.composing || box.value !== asShown(text) || !this.host.getClientRects().length) return false;
    const shown = editsAsShown(text, edits);
    if (!shown?.length) return false;
    // One piece of typing from the first place to the end of the last, so that the box's own Undo takes it back in one step.
    const from = shown[0].start;
    let typed = '', upTo = from;
    for (const edit of shown) {
      typed += box.value.slice(upTo, edit.start) + edit.text;
      upTo = edit.start + edit.length;
    }
    if (typed === box.value.slice(from, upTo)) return true;   // these words stand there already
    const { selectionStart, selectionEnd } = box, scrolled = this.host.scrollTop;
    // Typing goes to whoever has the keyboard, so the box must really have it before anything is typed.
    box.focus({ preventScroll: true });
    if (document.activeElement !== box) return false;
    box.setSelectionRange(from, upTo);
    typeInto(box, typed);
    const start = movedBy(selectionStart, shown);
    box.setSelectionRange(start, Math.max(start, movedBy(selectionEnd, shown)));
    this.host.scrollTop = scrolled;
    return true;
  }

  private scrollTo(offset: number, shown: string): void {
    if (offset === 0) { this.host.scrollTop = 0; return; }
    const top = this.measured(shown, node => {
      const range = document.createRange();
      range.setStart(node, offset);
      range.setEnd(node, offset + 1);
      return range.getClientRects()[0]?.top;
    });
    if (top !== undefined) this.host.scrollTop += top - this.host.getBoundingClientRect().top - 8;
  }

  /** Lays the text out once more, unseen, asks something about it and takes it away again. */
  private measured<Value>(shown: string, ask: (node: Text) => Value): Value | undefined {
    const layer = this.layer()?.nativeElement;
    if (!layer) return undefined;
    const copy = layer.cloneNode(false) as HTMLElement;
    // One more letter without a width, so the end of the text is a place too.
    const node = document.createTextNode(`${shown}\u200B`);
    copy.append(node);
    this.host.append(copy);
    try {
      return ask(node);
    } finally {
      copy.remove();
    }
  }

  // ── Finding ──

  /** Ctrl+F. The bar opens with the words looked for last; when it is open already, the keyboard goes back to its field. */
  private openFind(): void {
    if (this.finding()) { this.bar()?.focus(); return; }
    this.finding.set(true);
    this.seek(lastSought);
  }

  /** Other words: the first place at the cursor or after it is lit, or the first of all when none comes after it. */
  protected seek(words: string): void {
    lastSought = words;
    this.sought.set(words);
    this.hitAt.set(Math.max(0, placeFrom(this.hits(), toModel(this.text(), this.box()?.nativeElement.selectionStart ?? 0))));
    this.showHit();
  }

  /** To the next place or the one before, and round again at either end. */
  protected stepTo(by: 1 | -1): void {
    const count = this.hits().length;
    if (!count) return;
    this.hitAt.set((this.litAt() + by + count) % count);
    this.showHit();
  }

  /** The keyboard goes back to the box, where the lit place is still selected. */
  protected closeFind(): void {
    this.finding.set(false);
    this.focus();
  }

  /** Selects the lit place, as any find does, so typing replaces it and closing the bar leaves it selected, and brings it into view. */
  private showHit(): void {
    const box = this.box()?.nativeElement, hit = this.hits()[this.litAt()];
    if (!box || !hit) return;
    const text = this.text(), start = toShown(text, hit.start);
    box.setSelectionRange(start, toShown(text, hit.start + hit.length));
    this.reveal(start, asShown(text));
  }

  /** Scrolls the box, and whatever it stands in, as little as it takes for a place to be in view and clear of the find bar. */
  private reveal(offset: number, shown: string): void {
    const above = this.host.clientHeight >= ROOMY ? ABOVE_FOUND : BELOW_FOUND;
    this.measured(shown, node => {
      // A letter without a width at that place, because only an element can be asked to come into view.
      const mark = document.createElement('span');
      mark.textContent = '\u200B';
      mark.style.scrollMargin = `${above}px 0 ${BELOW_FOUND}px`;
      node.parentNode?.insertBefore(mark, node.splitText(offset));
      mark.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  /** The keys of finding, for the box that has the keyboard. True when the press was one of them. */
  private findKeyed(event: KeyboardEvent): boolean {
    const key = findKeyOf(event);
    // Escape means something here only while the bar is open.
    if (!key || key === 'close' && !this.finding()) return false;
    // Nothing around the box may take the press for its own as well.
    event.preventDefault();
    event.stopPropagation();
    if (key === 'close') this.closeFind();
    // Going on without a bar opens it, at the first place from the cursor.
    else if (key === 'open' || !this.finding()) this.openFind();
    else this.stepTo(key === 'next' ? 1 : -1);
    return true;
  }

  // ── The operator's hand ──

  protected typed(event: Event): void {
    if (this.replacing) return;
    const kind = (event as InputEvent).inputType ?? '';
    this.undoing = kind.startsWith('history');
    this.last = '';
    this.textChange.emit(this.box()!.nativeElement.value);
    if (this.typing) return;
    this.typing = true;
    this.pick.emit({ places: [], adding: false });
  }

  protected composed(): void {
    this.composing = false;
    const box = this.box()?.nativeElement;
    if (box) this.show(this.text(), box);
  }

  protected keyed(event: KeyboardEvent): void {
    this.undoing = false;
    if (this.findKeyed(event)) return;
    if (event.key !== 'Enter' || event.isComposing || event.ctrlKey || !this.singleLine()) return;
    const box = this.box()!.nativeElement;
    if (event.altKey) {
      event.preventDefault();
      if (this.editable()) typeInto(box, '\n');
    } else if (this.hearsReturn) {
      if (event.shiftKey) return;   // a new line
      event.preventDefault();
      this.enters.next();
    } else {
      event.preventDefault();
      focusNext(box);
    }
  }

  protected pressed(event: PointerEvent): void {
    if (event.button !== 0) return;
    this.tracking = true;
    this.undoing = false;
    const done = (up: PointerEvent) => {
      window.removeEventListener('pointerup', done);
      window.removeEventListener('pointercancel', done);
      // The box settles its selection after this event.
      setTimeout(() => {
        this.tracking = false;
        this.picked(event.ctrlKey, up);
      });
    };
    window.addEventListener('pointerup', done);
    window.addEventListener('pointercancel', done);
  }

  /** Selections made with the keys or a menu. */
  protected selected(): void {
    const box = this.box()?.nativeElement;
    if (!box || this.replacing || this.tracking || this.composing || this.undoing || box.selectionStart === box.selectionEnd) return;
    if (`${box.selectionStart}-${box.selectionEnd}` !== this.last) this.picked(false);
  }

  private picked(adding: boolean, at?: PointerEvent): void {
    const box = this.box()?.nativeElement;
    if (!box) return;
    const { selectionStart: start, selectionEnd: end } = box;
    this.last = `${start}-${end}`;
    this.typing = false;
    const isBeside = start === end && at !== undefined && this.isBeside(at, box.value);
    this.pick.emit({ places: isBeside ? [] : [placeInModel(this.text(), start, end)], adding });
  }

  private isBeside({ clientX, clientY }: PointerEvent, shown: string): boolean {
    const isOn = this.measured(shown, node => {
      const range = document.createRange();
      range.setStart(node, 0);
      range.setEnd(node, shown.length);
      return [...range.getClientRects()].some(line =>
        clientX >= line.left - NEAR && clientX <= line.right + NEAR && clientY >= line.top - NEAR && clientY <= line.bottom + NEAR);
    });
    return isOn === false;
  }

  // ── Pictures and files ──

  protected pasted(event: ClipboardEvent): void {
    const pictures = [...event.clipboardData?.files ?? []];
    // Text wins over a picture of the same thing, which spreadsheets and word processors put beside it.
    if (!this.takesPictures(pictures) || event.clipboardData?.getData('text/plain')) return;
    event.preventDefault();
    this.pictureDrops.next(pictures);
  }

  protected over(event: DragEvent): void {
    if (this.editable() && event.dataTransfer?.types.includes('Files')) event.preventDefault();
  }

  protected dropped(event: DragEvent): void {
    const files = [...event.dataTransfer?.files ?? []];
    if (!files.length || !this.editable()) return;
    // The window would open the file, and the screen around the box would take it a second time.
    event.preventDefault();
    event.stopPropagation();
    if (this.takesPictures(files)) this.pictureDrops.next(files);
    else if (this.filesAreHeard() ?? this.fileDrops.observed)this.fileDrops.next(files);
    else typeInto(this.box()!.nativeElement, files.map(file => file.name).join(' '));
  }

  private takesPictures(files: File[]): boolean {
    return this.pictureDrops.observed && this.editable() && files.length > 0 && files.every(file => file.type.startsWith('image/'));
  }
}
