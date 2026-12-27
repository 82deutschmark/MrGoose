/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The bar on top of a pane: its name, a short detail such as a count, and its buttons on the right. When room is
 *          short the name gives way, not the buttons. A text field among the buttons needs a width of its own.
 * SRP/DRY check: Pass - looks only. PaneHeader in Kit.swift.
 */
import { Component, input } from '@angular/core';
import { NameLabelComponent } from './name-label.component';

@Component({
  selector: 'swan-pane-header',
  imports: [NameLabelComponent],
  template: `
    <!-- A name too long for the bar is cut short, so the whole of it is in the help. -->
    <h2 [title]="title()">@if (emoji()) { <swan-name-label [emoji]="emoji()" [text]="title()" /> } @else { {{ title() }} }</h2>
    @if (detail()) { <span class="detail" [title]="detail()">{{ detail() }}</span> }
    <span class="buttons"><ng-content /></span>
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 6px; flex: none; height: 28px; min-width: 0; padding: 0 8px; }
    h2 { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    swan-name-label { vertical-align: bottom; }
    .detail { flex: 0 10 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--swan-quiet); font-variant-numeric: tabular-nums; }
    .buttons { display: flex; align-items: center; gap: 6px; flex: none; margin-left: auto; padding-left: 4px; }
  `,
})
export class PaneHeaderComponent {
  readonly title = input.required<string>();
  readonly detail = input('');
  readonly emoji = input('');
}
