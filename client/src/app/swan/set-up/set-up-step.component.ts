/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One step of Set Up: its number and title, whether it is done, how things stand, and what there is to do.
 * SRP/DRY check: Pass - Step in SetupView.swift.
 */
import { Component, input } from '@angular/core';
import { CardComponent } from '../kit/card.component';
import { IconComponent } from '../kit/icon.component';
import { NameLabelComponent } from '../kit/name-label.component';

@Component({
  selector: 'swan-set-up-step',
  imports: [CardComponent, IconComponent, NameLabelComponent],
  template: `
    <swan-card>
      <div class="head">
        <span class="quiet" [attr.aria-label]="'Step ' + number()">{{ number() }}</span>
        <h2><swan-name-label [emoji]="emoji()" [text]="title()" /></h2>
        @if (isDone()) { <span class="done" role="img" aria-label="Finished"><swan-icon name="check" [size]="9" /></span> }
        <span class="state quiet" [title]="state()">{{ state() }}</span>
      </div>
      <ng-content />
    </swan-card>
  `,
  styles: `
    :host { display: block; }
    swan-card { display: flex; flex-direction: column; gap: 6px; }
    .head { display: flex; align-items: center; gap: 6px; min-width: 0; }
    h2 { min-width: 0; font-size: 13px; }
    .quiet { color: var(--swan-quiet); font-variant-numeric: tabular-nums; }
    .done { display: grid; flex: none; place-items: center; width: 14px; height: 14px; border-radius: 50%; background: var(--swan-accent); color: var(--swan-on-accent); }
    .state { flex: 1; min-width: 0; margin-left: 8px; overflow: hidden; text-align: right; text-overflow: ellipsis; white-space: nowrap; }
  `,
})
export class SetUpStepComponent {
  readonly number = input.required<number>();
  readonly emoji = input.required<string>();
  readonly title = input.required<string>();
  readonly isDone = input(false);
  readonly state = input('');
}
