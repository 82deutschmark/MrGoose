/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One card of Tape's form: its emoji and title, its buttons on the right (slot `[buttons]`), and its fields. With `open` given
 *          the head folds the fields away and shows how many rows there are.
 * SRP/DRY check: Pass - TapeSection in TapeView.swift, around the kit's card and name label.
 */
import { Component, input, output } from '@angular/core';
import { CardComponent } from '../kit/card.component';
import { IconComponent } from '../kit/icon.component';
import { NameLabelComponent } from '../kit/name-label.component';

@Component({
  selector: 'swan-tape-section',
  imports: [CardComponent, IconComponent, NameLabelComponent],
  template: `
    <swan-card>
      <div class="head">
        @if (open() === undefined) {
          <h3><swan-name-label [emoji]="emoji()" [text]="title()" /></h3>
        } @else {
          <h3><button type="button" [attr.aria-expanded]="open()" [title]="open() ? 'Fold this away' : 'Show this'" (click)="openChange.emit(!open())">
            <swan-name-label [emoji]="emoji()" [text]="title()" /><span class="count">{{ count() }}</span><swan-icon name="chevron-right" [size]="10" />
          </button></h3>
        }
        <span class="buttons"><ng-content select="[buttons]" /></span>
      </div>
      @if (open() ?? true) { <div class="content"><ng-content /></div> }
    </swan-card>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .head { display: flex; align-items: center; gap: 6px; min-height: 18px; }
    h3 { min-width: 0; }
    button { display: flex; align-items: center; gap: 6px; max-width: 100%; padding: 0; border: 0; border-radius: 3px; background: none; font-weight: inherit; cursor: default; }
    .count { color: var(--swan-quiet); font-weight: 400; font-variant-numeric: tabular-nums; }
    swan-icon { color: var(--swan-quiet); transition: transform .12s; }
    button[aria-expanded="true"] swan-icon { transform: rotate(90deg); }
    .buttons { display: flex; align-items: center; gap: 6px; flex: none; margin-left: auto; }
    .content { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; margin-top: 6px; }
    @media (prefers-reduced-motion: reduce) { swan-icon { transition: none; } }
  `,
})
export class TapeSectionComponent {
  readonly emoji = input.required<string>();
  readonly title = input.required<string>();
  readonly count = input(0);
  /** Left out it cannot be folded. */
  readonly open = input<boolean>();
  readonly openChange = output<boolean>();
}
