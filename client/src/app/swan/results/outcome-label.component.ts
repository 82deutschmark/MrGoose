/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: How an attempt ended, as the Arena words it, with its emoji and colour; and the short date of an attempt. Both stand in the
 *          list of attempts and over one in full.
 * SRP/DRY check: Pass - the emoji are kit/emoji.ts. noteOf in core/ writes a longer date with the year, for Notes.
 */
import { Component, input } from '@angular/core';
import type { IsoDate, Outcome } from '../contracts';
import { OUTCOME_EMOJI } from '../kit/emoji';
import { NameLabelComponent } from '../kit/name-label.component';

const SHORT = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Day, month and time. "" when it is not known. */
export function attemptDate(date: IsoDate | undefined): string {
  const time = date ? Date.parse(date) : NaN;
  return Number.isNaN(time) ? '' : SHORT.format(time);
}

@Component({
  selector: 'swan-outcome-label',
  imports: [NameLabelComponent],
  host: { '[class]': 'outcome()' },
  template: `<swan-name-label [emoji]="emoji[outcome()]" [text]="outcome()" />`,
  styles: `
    :host { display: inline-flex; min-width: 0; }
    :host(.Break) { color: var(--swan-broke); }
    :host(.Held) { color: var(--swan-held); }
    :host(.Pending) { color: var(--swan-pending); }
  `,
})
export class OutcomeLabelComponent {
  readonly outcome = input.required<Outcome>();
  protected readonly emoji = OUTCOME_EMOJI;
}
