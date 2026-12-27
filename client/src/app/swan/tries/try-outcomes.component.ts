/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: How a try ended on each model: the Arena's word, and the operator's own beside it, written down as soon as it is picked.
 *          From TryOutcomes in TryView.swift.
 * SRP/DRY check: Pass - the results are read off the try by core/try-list.ts; the panel around it is try-panel.component.ts.
 */
import { Component, computed, inject, input, output, signal } from '@angular/core';
import type { MenuEntry, Try, TryOutcome } from '../contracts';
import { ENDING_TITLES, type TryResult, tryResults } from '../core/try-list';
import { ENDING_EMOJI } from '../kit/emoji';
import { MenuComponent } from '../kit/menu.component';
import { TriesStore } from './tries.store';

const wordOf = (outcome: TryOutcome): string => `${ENDING_EMOJI[outcome]} ${ENDING_TITLES[outcome]}`;

@Component({
  selector: 'swan-try-outcomes',
  imports: [MenuComponent],
  template: `
    <div class="head"><h3>How it ended</h3><swan-menu [entries]="others()" [disabled]="!others().length" (picked)="add($event)">Add Model</swan-menu></div>
    @if (rows().length) {
      <div class="rows">
        @for (row of rows(); track row.model) {
          <span class="model" [title]="row.model">{{ row.model }}</span>
          <span class="arena" title="What the Arena says">{{ row.arena ? wordOf(row.arena) : 'No result' }}</span>
          <select title="What you say. It goes first wherever this try is shown." [attr.aria-label]="'Your outcome on ' + row.model" (change)="mark($event, row.model)">
            <option value="" [selected]="!row.yours">As the Arena</option>
            @for (choice of choices; track choice.id) { <option [value]="choice.id" [selected]="choice.id === row.yours">{{ choice.label }}</option> }
          </select>
        }
      </div>
    } @else { <p>The Arena's results arrive by themselves. Add a model to give one of your own.</p> }
  `,
  styles: `
    :host { display: block; padding-top: 8px; border-top: 1px solid var(--swan-line); }
    .head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
    .rows { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 4px 8px; max-height: 160px; overflow: auto; }
    .model { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .arena, p { color: var(--swan-quiet); }
    p { margin: 0; }
  `,
})
export class TryOutcomesComponent {
  readonly one = input.required<Try>();
  /** Those of the challenge. */
  readonly models = input.required<string[]>();
  /** The model on the page always has a row. "" for none. */
  readonly onPage = input.required<string>();
  readonly problem = output<string>();

  private readonly tries = inject(TriesStore);
  protected readonly wordOf = wordOf;
  protected readonly choices = (Object.keys(ENDING_TITLES) as TryOutcome[]).map(id => ({ id, label: wordOf(id) }));
  /** Models picked here that have no outcome yet. */
  private readonly added = signal<string[]>([]);

  protected readonly rows = computed((): TryResult[] => {
    const results = tryResults(this.one()), extra = new Set([...this.added(), this.onPage()].filter(Boolean));
    for (const { model } of results) extra.delete(model);
    return [...results, ...[...extra].map((model): TryResult => ({ model, shown: 'untested' }))];
  });
  protected readonly others = computed(() => {
    const have = new Set(this.rows().map(row => row.model));
    return this.models().filter(model => !have.has(model)).map((model): MenuEntry => ({ kind: 'item', id: model, label: model }));
  });

  protected add(model: string): void { this.added.update(all => all.includes(model) ? all : [...all, model]); }

  protected mark(event: Event, model: string): void {
    // So taking yours back does not make the row disappear.
    this.add(model);
    const answer = this.tries.mark(this.one().id, ((event.target as HTMLSelectElement).value || null) as TryOutcome | null, model);
    if ('problem' in answer) this.problem.emit(answer.problem);
  }
}
