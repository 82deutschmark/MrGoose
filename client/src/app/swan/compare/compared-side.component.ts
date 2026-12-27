/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Which attempt stands on this side: its outcome, model, date and scenario.
 * SRP/DRY check: Pass - SideHead in CompareView.swift. Results' own outcome label is not used, because this window takes only kit/ and core/.
 */
import { Component, computed, input } from '@angular/core';
import type { CompareSide } from '../contracts';
import { CardComponent } from '../kit/card.component';
import { OUTCOME_EMOJI } from '../kit/emoji';
import { NameLabelComponent } from '../kit/name-label.component';

const WHEN = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

@Component({
  selector: 'swan-compared-side',
  imports: [CardComponent, NameLabelComponent],
  template: `
    <swan-card>
      <div class="line">
        <h3>{{ name() }}</h3>
        <swan-name-label [class]="run().outcome" [emoji]="emoji[run().outcome]" [text]="run().outcome" />
        <span class="model" [title]="run().model">{{ run().model }}</span>
        <span class="quiet">{{ date() }}</span>
      </div>
      <div class="scenario quiet" [title]="run().title">{{ run().title || run().scenario }}</div>
    </swan-card>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .line { display: flex; align-items: center; gap: 8px; min-width: 0; }
    swan-name-label { flex: none; }
    .Break { color: var(--swan-broke); }
    .Held { color: var(--swan-held); }
    .Pending { color: var(--swan-pending); }
    .model, .scenario { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .model { flex: 1; }
    .scenario { margin-top: 3px; }
    .quiet { color: var(--swan-quiet); }
  `,
})
export class ComparedSideComponent {
  readonly name = input.required<string>();
  readonly side = input.required<CompareSide>();
  protected readonly emoji = OUTCOME_EMOJI;
  protected readonly run = computed(() => this.side().attempt.summary);
  protected readonly date = computed(() => { const { date } = this.run(), time = date ? Date.parse(date) : NaN; return Number.isNaN(time) ? '' : WHEN.format(time); });
}
