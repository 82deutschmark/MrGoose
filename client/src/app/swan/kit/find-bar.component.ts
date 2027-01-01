/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The find bar of an exact text box: a field, which of the places found is lit and how many there are, the one before,
 *          the next one and Done. It lies over the top right corner of its box, or under a box too low for that, and follows the
 *          box when the window or anything around it moves. It only asks: what is found and which place is lit is the box's own
 *          business (exact-text.component.ts). Return goes to the next place and Shift+Return to the one before; Ctrl+G and F3
 *          do the same from the box as well; Escape and Done close it. Find only, no replacing.
 * SRP/DRY check: Pass - the Mac gets this bar from the system (usesFindBar in ExactTextView.swift), so here the app draws one.
 *          Where it goes is floating.ts, its buttons are the kit's own. Its four keys are told apart here and not with the
 *          shell's table (shell/key-rows.ts), because the kit takes nothing from the shell.
 */
import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, output, viewChild } from '@angular/core';
import { ButtonDirective } from './button.directive';
import { placeInCorner, windowSize } from './floating';
import { IconComponent } from './icon.component';

export type FindKey = 'open' | 'next' | 'before' | 'close';

/** The key in small letters. On a keyboard with other letters, such as a Russian one, the key's place says which Latin letter it is. */
const keyOf = ({ key, code }: KeyboardEvent): string => (/^[a-z]$/i.test(key) || !code.startsWith('Key') ? key : code.slice(3)).toLowerCase();

/** What a press means for finding, in the box and in the bar alike. Null for every other key, and while a letter is half typed.
 *  A press with Alt or AltGr types a letter on many keyboards, so it is never one of these. */
export function findKeyOf(press: KeyboardEvent): FindKey | null {
  if (press.isComposing || press.altKey || press.metaKey || press.getModifierState('AltGraph')) return null;
  const key = keyOf(press), { ctrlKey: ctrl, shiftKey: shift } = press;
  if (key === 'f' && ctrl && !shift) return 'open';
  if (key === 'g' && ctrl || key === 'f3' && !ctrl) return shift ? 'before' : 'next';
  return key === 'escape' && !ctrl && !shift ? 'close' : null;
}

@Component({
  selector: 'swan-find-bar',
  imports: [ButtonDirective, IconComponent],
  host: { '(window:resize)': 'place()' },
  template: `
    <div #panel class="panel" popover="manual" role="search" [attr.aria-label]="name()">
      <swan-icon class="glass" name="search" [size]="12" />
      <input #field type="text" autocomplete="off" spellcheck="false" placeholder="Find" [attr.aria-label]="name()" [value]="words()"
        (input)="wordsChange.emit(field.value)" (keydown)="keyed($event)" />
      <span class="count" aria-live="polite">{{ count() }}</span>
      <button swanButton look="plain" type="button" aria-label="The one before" title="The one before (Shift+Return)" [disabled]="!found()" (click)="step.emit(-1)"><swan-icon class="back" name="chevron-right" [size]="12" /></button>
      <button swanButton look="plain" type="button" aria-label="The next one" title="The next one (Return)" [disabled]="!found()" (click)="step.emit(1)"><swan-icon name="chevron-right" [size]="12" /></button>
      <button swanButton type="button" title="Close (Escape)" (click)="closed.emit()">Done</button>
    </div>
  `,
  styles: `
    :host { display: contents; }
    .panel { position: fixed; inset: auto; box-sizing: border-box; align-items: center; gap: 4px; width: 340px; max-width: calc(100vw - 12px); margin: 0; padding: 4px 4px 4px 8px; overflow: hidden;
      border: 0; border-radius: 7px; background: var(--swan-panel); box-shadow: var(--swan-float); color: var(--swan-text); font: 12px/1.35 var(--swan-sans); text-align: left; white-space: nowrap; }
    .panel:popover-open { display: flex; }
    .glass, .count { flex: none; color: var(--swan-quiet); }
    input { flex: 1 1 0; min-width: 0; }
    .count { font-size: 11px; font-variant-numeric: tabular-nums; }
    .back { transform: scaleX(-1); }
  `,
})
export class FindBarComponent {
  /** The box it belongs to: it lies in that box's corner. */
  readonly anchor = input.required<HTMLElement>();
  readonly boxName = input.required<string>();
  readonly words = input.required<string>();
  /** How many places have these words. */
  readonly found = input.required<number>();
  /** Which of them is lit, counted from 0; -1 while none is. */
  readonly lit = input.required<number>();

  readonly wordsChange = output<string>();
  /** 1 for the next place, -1 for the one before. */
  readonly step = output<1 | -1>();
  readonly closed = output<void>();

  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  protected readonly name = computed(() => `Find in ${this.boxName()}`);
  protected readonly count = computed(() => {
    if (!this.words()) return '';
    return this.found() ? `${(this.lit() + 1).toLocaleString('en')} of ${this.found().toLocaleString('en')}` : 'Not found';
  });

  constructor() {
    afterNextRender(() => {
      this.panel().nativeElement.showPopover();
      this.place();
      this.focus();
    });
    // The box changes its size with its text and with the panes around it, and anything it stands in can scroll.
    const watcher = new ResizeObserver(() => this.place());
    effect(onCleanup => {
      const anchor = this.anchor();
      watcher.observe(anchor);
      onCleanup(() => watcher.unobserve(anchor));
    });
    const moved = (): void => this.place();
    document.addEventListener('scroll', moved, { capture: true, passive: true });
    inject(DestroyRef).onDestroy(() => {
      watcher.disconnect();
      document.removeEventListener('scroll', moved, true);
    });
  }

  /** The keyboard goes to the field, with its words selected, so that typing begins a new search. */
  focus(): void {
    const field = this.field().nativeElement;
    field.focus({ preventScroll: true });
    field.select();
  }

  protected place(): void {
    const panel = this.panel().nativeElement;
    if (!panel.matches(':popover-open')) return;
    const { left, top } = placeInCorner(this.anchor().getBoundingClientRect(), { width: panel.offsetWidth, height: panel.offsetHeight }, windowSize());
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }

  protected keyed(event: KeyboardEvent): void {
    const isReturn = event.key === 'Enter' && !event.isComposing && !event.ctrlKey && !event.altKey;
    const key = isReturn ? (event.shiftKey ? 'before' : 'next') : findKeyOf(event);
    if (!key) return;
    // Nothing around the box may take these for its own: Return would send a form, Escape would close a panel.
    event.preventDefault();
    event.stopPropagation();
    if (key === 'open') this.focus();
    else if (key === 'close') this.closed.emit();
    else this.step.emit(key === 'next' ? 1 : -1);
  }
}
