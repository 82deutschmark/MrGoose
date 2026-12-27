/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The strip over a text box: which attempt the operator works from, its fields to go to, or what went wrong. It takes no room
 *          while nothing is in hand.
 * SRP/DRY check: Pass - PastStrip in PastPicker.swift. What a chip does is past.store.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { TakerId } from '../contracts';
import { tryCode } from '../core/try-list';
import { SWAN_TRIES } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { OutcomeLabelComponent, attemptDate } from '../results/outcome-label.component';
import { FieldChipsComponent } from './field-chips.component';
import { PastStore } from './past.store';

@Component({
  selector: 'swan-past-strip',
  imports: [ButtonDirective, FieldChipsComponent, IconComponent, OutcomeLabelComponent, ProblemBarComponent],
  template: `
    @if (past.problem() || past.inHand()) {
      <div class="strip">
        @if (past.problem(); as problem) { <swan-problem-bar class="wide" [text]="problem" /> }
        @else if (past.inHand(); as hand) {
          <swan-outcome-label [outcome]="hand.summary.outcome" />
          <span class="name" [title]="help()">{{ name() }}</span>
          @if (past.fields().length) { <swan-field-chips [fields]="past.fields()" [lit]="hand.field ?? null" [needsBox]="screen() === 'arena'" (picked)="past.work($event, screen())" /> }
          @else { <span class="wide quiet">No text in this attempt</span> }
        }
        <button swanButton look="plain" type="button" aria-label="Close" [title]="past.problem() ? 'Hide this message' : 'Stop working from this attempt. The text stays.'" (click)="past.letGo()"><swan-icon name="cross" [size]="11" /></button>
      </div>
    }
  `,
  styles: `
    :host { display: block; flex: none; min-width: 0; }
    .strip { display: flex; align-items: center; gap: 8px; min-height: 28px; padding: 0 8px; border-bottom: 1px solid var(--swan-line); background: var(--swan-panel); font-size: 11px; }
    swan-outcome-label { flex: none; }
    .name { flex: 0 1 auto; max-width: 45%; overflow: hidden; text-overflow: ellipsis; white-space: pre; }
    .wide { flex: 1; min-width: 0; }
    .quiet { color: var(--swan-quiet); }
  `,
})
export class PastStripComponent {
  readonly screen = input.required<TakerId | 'arena'>();
  protected readonly past = inject(PastStore);
  private readonly tries = inject(SWAN_TRIES);

  protected readonly name = computed(() => {
    const summary = this.past.inHand()?.summary;
    if (!summary) return '';
    const one = this.tries.tryOf(summary.id);
    return [one && tryCode(one), summary.scenario, summary.model, attemptDate(summary.date)].filter(Boolean).join('  ');
  });
  protected readonly help = computed(() => {
    const summary = this.past.inHand()?.summary;
    return summary ? [summary.title || summary.scenario, summary.model, attemptDate(summary.date)].filter(Boolean).join(', ') : '';
  });
}
