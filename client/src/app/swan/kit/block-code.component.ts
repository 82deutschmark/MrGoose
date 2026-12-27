/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A code made of block characters, such as a QR code, as one drawing: black on white, all of it in view, never larger
 *          than its letters would be at 13 pixels. Ctrl+C in it copies the whole text; parts of it cannot be selected.
 * SRP/DRY check: Pass - the shapes are block-shapes.ts; exact-text.component.ts decides when a text is a code.
 */
import { Component, computed, input } from '@angular/core';
import { drawBlocks } from './block-shapes';

/** The width of one letter at 13 pixels. A place is twice as tall as it is wide. */
const CELL = 7.8;
/** White paper beyond the code, in pixels. */
const SIDE = 4, ENDS = 6;

@Component({
  selector: 'swan-block-code',
  host: { tabindex: '0', role: 'img', 'aria-label': 'A code drawn in block characters. Copy gives its text.', '(copy)': 'copy($event)' },
  template: `
    <svg shape-rendering="crispEdges" preserveAspectRatio="xMinYMin meet" aria-hidden="true" [attr.viewBox]="view()"
      [style.max-width.px]="width()" [style.max-height.px]="height()"><rect class="paper" [attr.x]="left" [attr.y]="top" width="100%" height="100%" /><path [attr.d]="drawing().path" /></svg>
  `,
  styles: `
    :host { display: block; box-sizing: border-box; width: 100%; height: 100%; min-height: 0; padding: 2px; overflow: hidden; outline-offset: -2px; }
    svg { display: block; width: 100%; height: 100%; }
    path { fill: var(--swan-code-ink); }
    .paper { fill: var(--swan-code-paper); }
  `,
})
export class BlockCodeComponent {
  readonly text = input.required<string>();
  protected readonly drawing = computed(() => drawBlocks(this.text()));
  protected readonly left = -SIDE / CELL;
  protected readonly top = -ENDS / CELL;
  protected readonly width = computed(() => this.drawing().columns * CELL + 2 * SIDE);
  protected readonly height = computed(() => this.drawing().rows * 2 * CELL + 2 * ENDS);
  protected readonly view = computed(() => `${this.left} ${this.top} ${this.width() / CELL} ${this.height() / CELL}`);

  protected copy(event: ClipboardEvent): void {
    event.preventDefault();
    event.clipboardData?.setData('text/plain', this.text());
  }
}
