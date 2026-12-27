/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What a screen or pane shows when there is nothing in it yet, with room for a button under the words.
 * SRP/DRY check: Pass - looks only. EmptyPane in Kit.swift.
 */
import { Component, input } from '@angular/core';

@Component({
  selector: 'swan-empty-pane',
  template: `
    <span class="emoji" aria-hidden="true">{{ emoji() }}</span>
    <h2>{{ title() }}</h2>
    @if (text()) { <p>{{ text() }}</p> }
    <ng-content />
  `,
  styles: `
    :host { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; width: 100%; height: 100%; min-height: 0; padding: 16px; overflow: auto; text-align: center; }
    .emoji { font-size: 40px; line-height: 1.2; }
    h2 { font-size: 13px; }
    p { max-width: 60ch; color: var(--swan-quiet); white-space: pre-line; }
  `,
})
export class EmptyPaneComponent {
  readonly emoji = input.required<string>();
  readonly title = input.required<string>();
  readonly text = input('');
}
