/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The board on Transform and Mix: every transform, code and script at once, in lines under its group. Names never move or
 *          disappear. Those that miss the filter or would do nothing are faint in place, and can still be clicked. It scrolls
 *          only when all of it does not fit. Tab reaches the board once; the arrow keys go from name to name.
 * SRP/DRY check: Pass - TransformBoard.swift, looks and layout. What is faint and what a click does is the BoardOwner's.
 */
import { Component, DestroyRef, ElementRef, afterRenderEffect, computed, inject, input, signal, viewChildren } from '@angular/core';
import { groupEmoji } from '../kit/emoji';
import { KeyDirective } from '../kit/key.directive';
import { NameLabelComponent } from '../kit/name-label.component';
import { type BoardSize, KEY_GAP, planBoard } from './board-layout';
import type { BoardName } from './board-names';
import type { BoardOwner, BoardPointer } from './board-owner';

/** What a key has beside its words: 4 of room and a line of 1, at both sides. */
const KEY_SIDES = 10;

@Component({
  selector: 'swan-name-board',
  imports: [KeyDirective, NameLabelComponent],
  host: { '[style.--row.px]': 'size().row', '[style.--gutter.px]': 'size().gutter', '[style.--columns]': 'plan().columns', '[style.font-size.px]': 'size().text', '(keydown)': 'press($event)' },
  template: `
    @for (group of owner().groups(); track group.id; let at = $index) {
      <section>
        <h3><swan-name-label [emoji]="emoji(group.id)" [text]="group.title" /></h3>
        <div class="names">
          @for (name of group.names; track name.id) {
            <button swanKey type="button" [height]="size().row - gap" [radius]="3" [isOn]="owner().current().has(name.id)" [isLit]="name.id === owner().firstMatch()"
              [class.faint]="owner().isFaint(name.id) && !owner().current().has(name.id)" [style.grid-column]="'span ' + (plan().spans[at]?.[$index] ?? 1)"
              [attr.data-name]="name.id" [tabIndex]="name.id === reached() ? 0 : -1" [title]="name.note ? name.label + ': ' + name.note : name.label" [attr.aria-label]="name.label"
              [attr.aria-pressed]="owner().current().has(name.id)" (click)="owner().pick(name.id, $event.shiftKey)"
              (pointerenter)="pointer().set(name)" (pointerleave)="leave(name)" (focus)="last.set(name.id); pointer().set(name)" (blur)="leave(name)">
              <span #words class="words"><span [style.font-size.px]="size().text + name.growth">{{ name.look ?? name.label }}</span>
                @if (name.sample) { <span class="sample">{{ name.sample }}</span> }
                @if (name.param) { <span class="dot"></span> }
              </span>
            </button>
          }
        </div>
      </section>
    }
  `,
  styles: `
    :host { display: block; min-height: 0; overflow: hidden auto; font-family: var(--swan-letters); }
    section { position: relative; padding: 3px 0 0 var(--gutter); }
    section::before { content: ""; position: absolute; inset: 1px 0 auto; height: 1px; background: var(--swan-line); opacity: .6; }
    h3 { position: absolute; left: 0; width: var(--gutter); height: calc(var(--row) - 2px); padding-right: 6px; color: var(--swan-quiet); font-weight: 400; line-height: calc(var(--row) - 2px); }
    .names { display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); grid-auto-rows: var(--row); }
    button { --swan-key-padding: 0 4px; width: auto; margin-right: 2px; font: inherit; }
    .faint { opacity: .4; }
    button:focus-visible { z-index: 1; outline-offset: 0; }
    .words { display: flex; flex: none; align-items: baseline; gap: 3px; line-height: calc(var(--row) - 4px); }
    .sample { color: var(--swan-quiet); unicode-bidi: isolate; }
    .dot { align-self: center; width: 4px; height: 4px; border-radius: 50%; background: var(--swan-lit); }
    .on .sample { color: inherit; }
    .on .dot { background: currentColor; }
  `,
})
export class BoardComponent {
  readonly owner = input.required<BoardOwner>();
  readonly pointer = input.required<BoardPointer>();
  readonly size = input.required<BoardSize>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly words = viewChildren<ElementRef<HTMLElement>>('words');
  /** How wide each name wants to be, in the order they stand. Measured once for each size and again when a font arrives. */
  private readonly widths = signal<number[]>([]);
  private readonly fonts = signal(0);
  private readonly room = signal({ width: 0, inside: 0, height: 0 });
  /** The name the keyboard was on last. */
  protected readonly last = signal<string | null>(null);
  protected readonly gap = KEY_GAP;
  protected readonly emoji = groupEmoji;

  protected readonly reached = computed(() => {
    const names = this.owner().groups().flatMap(group => group.names);
    return (names.find(name => name.id === this.last()) ?? names[0])?.id;
  });

  protected readonly plan = computed(() => {
    let from = 0;
    const widths = this.widths(), { width, inside, height } = this.room();
    const wanted = this.owner().groups().map(group => widths.slice(from, from += group.names.length));
    // The scroll bar takes width, so a board that has one can need more lines and would keep it where all of it fits without.
    const whole = planBoard(wanted, width, this.size());
    return inside === width || whole.height <= height ? whole : planBoard(wanted, inside, this.size());
  });

  constructor() {
    const watcher = new ResizeObserver(() => this.room.set({ width: this.host.offsetWidth, inside: this.host.clientWidth, height: this.host.clientHeight }));
    watcher.observe(this.host);
    inject(DestroyRef).onDestroy(() => watcher.disconnect());
    void document.fonts.ready.then(() => this.fonts.update(count => count + 1));
    afterRenderEffect({
      read: () => {
        this.size();
        this.fonts();
        this.widths.set(this.words().map(words => words.nativeElement.getBoundingClientRect().width + KEY_SIDES));
      },
    });
  }

  protected leave(name: BoardName): void { this.pointer().update(now => (now === name ? null : now)); }

  protected press(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey) return;
    const keys = [...this.host.querySelectorAll<HTMLButtonElement>('[data-name]')], at = keys.findIndex(key => key === document.activeElement);
    if (at < 0) return;
    const to = { ArrowRight: keys[at + 1], ArrowLeft: keys[at - 1], Home: keys[0], End: keys.at(-1), ArrowDown: nearest(keys.slice(at + 1), keys[at]), ArrowUp: nearest(keys.slice(0, at).reverse(), keys[at]) }[event.key];
    if (!to) return;
    event.preventDefault();
    to.focus();
  }
}

/** The key above or below: in the first line that is another one, the one closest by its left side. `keys` go away from `from`. */
function nearest(keys: HTMLElement[], from: HTMLElement): HTMLElement | undefined {
  const { left, top } = from.getBoundingClientRect(), places = keys.map(key => ({ key, box: key.getBoundingClientRect() }));
  // The key under the pointer is a pixel higher than the others of its line.
  const next = places.find(({ box }) => Math.abs(box.top - top) > 4);
  const line = next ? places.filter(({ box }) => Math.abs(box.top - next.box.top) <= 4) : [];
  return line.reduce<typeof next>((best, one) => (!best || Math.abs(one.box.left - left) < Math.abs(best.box.left - left) ? one : best), undefined)?.key;
}
