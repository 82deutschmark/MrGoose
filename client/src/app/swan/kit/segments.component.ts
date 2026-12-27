/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One choice out of a few, side by side, as wide as its content. The arrow keys move the choice.
 * SRP/DRY check: Pass - the Mac's segmented control. mg-seg has MrGoose's own look and stays with the standard layout.
 */
import { Component, ElementRef, inject, input, output } from '@angular/core';
import type { Segment } from '../contracts';

@Component({
  selector: 'swan-segments',
  host: { role: 'radiogroup', '[attr.aria-label]': 'boxName()', '(keydown)': 'press($event)' },
  template: `
    @for (segment of segments(); track segment.id) {
      <button type="button" role="radio" [attr.aria-checked]="segment.id === value()" [attr.tabindex]="segment.id === value() ? 0 : -1" [class.on]="segment.id === value()"
        [disabled]="segment.disabled ?? false" [title]="segment.help ?? ''" (click)="choose(segment.id)">{{ segment.label }}</button>
    }
  `,
  styles: `
    :host { display: inline-flex; flex: none; height: 20px; padding: 1px; border-radius: 5px; background: var(--swan-chip); }
    button { padding: 0 8px; border: 0; border-radius: 4px; background: none; font: 12px/1 var(--swan-sans); white-space: nowrap; cursor: default; }
    button:hover:not(:disabled):not(.on) { background: color-mix(in srgb, var(--swan-key) 50%, transparent); }
    .on { background: var(--swan-panel); box-shadow: 0 0 0 .5px var(--swan-key-edge), 0 1px 1px var(--swan-key-edge); font-weight: 600; }
    button:disabled { opacity: .45; }
  `,
})
export class SegmentsComponent {
  readonly segments = input.required<Segment[]>();
  readonly value = input.required<string>();
  readonly boxName = input.required<string>();
  readonly valueChange = output<string>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected choose(id: string): void { if (id !== this.value()) this.valueChange.emit(id); }

  protected press(event: KeyboardEvent): void {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const open = this.segments().filter(segment => !segment.disabled);
    const next = open[(open.findIndex(segment => segment.id === this.value()) + by + open.length) % open.length];
    if (!next) return;
    this.choose(next.id);
    this.host.querySelectorAll('button')[this.segments().indexOf(next)]?.focus();
  }
}
