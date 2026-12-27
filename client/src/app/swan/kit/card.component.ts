/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A white box with a thin line around it, for one group of things on the grey ground of a screen.
 * SRP/DRY check: Pass - looks only. Card in Kit.swift.
 */
import { Component, input } from '@angular/core';

@Component({
  selector: 'swan-card',
  template: `@if (title()) { <h3>{{ title() }}</h3> }<ng-content />`,
  styles: `
    :host { display: block; min-width: 0; padding: 8px; border: 1px solid var(--swan-line); border-radius: 6px; background: var(--swan-panel); }
    h3 { margin-bottom: 6px; }
  `,
})
export class CardComponent {
  readonly title = input('');
}
