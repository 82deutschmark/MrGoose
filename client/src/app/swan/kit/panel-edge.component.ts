/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The line between two panes. Drag it to give the panel more or less room, double-click for its usual size, or move
 *          it with the arrow keys. The parent holds the size and keeps it.
 * SRP/DRY check: Pass - PanelEdge in ArenaView.swift, for all four sides. The keys are new, so it works without a mouse.
 */
import { Component, computed, input, output, signal } from '@angular/core';

/** How far one press of an arrow key moves it. */
const STEP = 16;

@Component({
  selector: 'swan-panel-edge',
  host: {
    role: 'separator', tabindex: '0', '[class.level]': '!isUpright()', '[class.dragging]': 'from() !== null',
    '[attr.aria-label]': 'boxName()', '[attr.aria-orientation]': "isUpright() ? 'vertical' : 'horizontal'",
    '[attr.aria-valuenow]': 'size()', '[attr.aria-valuemin]': 'least()', '[attr.aria-valuemax]': 'most()',
    '(pointerdown)': 'grab($event)', '(pointermove)': 'drag($event)', '(pointerup)': 'from.set(null)', '(pointercancel)': 'from.set(null)',
    '(dblclick)': 'give(usual())', '(keydown)': 'press($event)',
  },
  template: '',
  styles: `
    :host { position: relative; z-index: 1; flex: none; width: 7px; cursor: col-resize; touch-action: none; }
    :host::before { content: ""; position: absolute; inset: 0 3px; background: var(--swan-line); }
    :host(.level) { width: auto; height: 7px; cursor: row-resize; }
    :host(.level)::before { inset: 3px 0; }
    :host(:hover)::before, :host(.dragging)::before { background: var(--swan-key-edge); }
    :host(:focus-visible) { outline: none; }
    :host(:focus-visible)::before { background: var(--swan-control); box-shadow: 0 0 0 1px var(--swan-control); }
  `,
})
export class PanelEdgeComponent {
  readonly size = input.required<number>();
  readonly least = input(280);
  readonly most = input(800);
  readonly usual = input.required<number>();
  /** Which side of the panel it stands on. */
  readonly side = input<'left' | 'right' | 'top' | 'bottom'>('right');
  readonly boxName = input.required<string>();
  readonly sizeChange = output<number>();

  protected readonly isUpright = computed(() => this.side() === 'left' || this.side() === 'right');
  /** +1 when moving right or down makes the panel larger. */
  private readonly sign = computed(() => (this.side() === 'right' || this.side() === 'bottom' ? 1 : -1));
  protected readonly from = signal<{ pointer: number; size: number } | null>(null);

  protected grab(event: PointerEvent): void {
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.from.set({ pointer: this.along(event), size: this.size() });
  }

  protected drag(event: PointerEvent): void {
    const from = this.from();
    if (from) this.give(from.size + (this.along(event) - from.pointer) * this.sign());
  }

  protected press(event: KeyboardEvent): void {
    const [less, more] = this.isUpright() ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    if (event.key !== less && event.key !== more) return;
    event.preventDefault();
    this.give(this.size() + (event.key === more ? STEP : -STEP) * this.sign());
  }

  protected give(size: number): void {
    const next = Math.round(Math.min(this.most(), Math.max(this.least(), size)));
    if (next !== this.size()) this.sizeChange.emit(next);
  }

  private along(event: PointerEvent): number { return this.isUpright() ? event.clientX : event.clientY; }
}
