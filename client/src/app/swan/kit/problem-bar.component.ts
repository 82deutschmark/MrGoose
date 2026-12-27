/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What went wrong, in one place and one colour, read out when it appears. Takes no room when there is nothing to say.
 * SRP/DRY check: Pass - looks only. ProblemBar in Kit.swift.
 */
import { Component, input } from '@angular/core';
import { IconComponent } from './icon.component';

@Component({
  selector: 'swan-problem-bar',
  imports: [IconComponent],
  host: { role: 'alert' },
  template: `@if (text(); as text) { <div><swan-icon name="warning" [size]="13" /><span>{{ text }}</span></div> }`,
  styles: `
    :host { display: block; flex: none; min-width: 0; }
    div { display: flex; align-items: flex-start; gap: 6px; padding: 8px; color: var(--swan-problem); }
    swan-icon { margin-top: 1px; }
    span { min-width: 0; overflow-wrap: anywhere; white-space: pre-line; user-select: text; }
  `,
})
export class ProblemBarComponent {
  readonly text = input.required<string | null>();
}
