/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A titled box with its buttons on top and character, byte and word counts underneath. Its content fills the room
 *          between the two lines: a swan-exact-text goes in as it is, a swan-problem-bar can stand above it.
 * SRP/DRY check: Pass - looks only, put together from the header and the counts. TextPane in Kit.swift.
 */
import { Component, input } from '@angular/core';
import { PaneHeaderComponent } from './pane-header.component';
import { TextCountsComponent } from './text-counts.component';

@Component({
  selector: 'swan-text-pane',
  imports: [PaneHeaderComponent, TextCountsComponent],
  template: `
    <swan-pane-header [title]="title()" [detail]="detail()"><ng-content select="[header]" /></swan-pane-header>
    <div class="content"><ng-content /></div>
    <ng-content select="[foot]">
      @if (counted() !== null) { <swan-text-counts [text]="counted()!" /> }
    </ng-content>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; border: 1px solid var(--swan-line); border-radius: 6px; background: var(--swan-text-box); }
    .content { display: flex; flex: 1 1 0; flex-direction: column; min-height: 0; border: solid var(--swan-line); border-width: 1px 0; }
  `,
})
export class TextPaneComponent {
  readonly title = input.required<string>();
  readonly detail = input('');
  /** The text to count, or null for no counts. */
  readonly counted = input.required<string | null>();
}
