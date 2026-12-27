/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A quiet line that opens to show more: what went along with a question, or what a model thought.
 * SRP/DRY check: Pass - Fold in ChatTranscript.swift.
 */
import { Component, input, signal } from '@angular/core';
import { IconComponent } from '../kit/icon.component';

@Component({
  selector: 'swan-fold',
  imports: [IconComponent],
  template: `
    <button type="button" [attr.aria-expanded]="isOpen()" (click)="isOpen.set(!isOpen())"><span>{{ title() }}</span><swan-icon [name]="isOpen() ? 'chevron-down' : 'chevron-right'" [size]="9" /></button>
    @if (isOpen()) { <div>{{ text() }}</div> }
  `,
  styles: `
    :host { display: block; min-width: 0; max-width: 100%; color: var(--swan-quiet); }
    button { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; padding: 1px 0; border: 0; background: none; cursor: default; }
    button:hover { color: var(--swan-text); }
    span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    div { margin-top: 6px; padding-left: 10px; border-left: 2px solid var(--swan-line); white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; }
  `,
})
export class FoldComponent {
  readonly title = input.required<string>();
  readonly text = input.required<string>();
  protected readonly isOpen = signal(false);
}
