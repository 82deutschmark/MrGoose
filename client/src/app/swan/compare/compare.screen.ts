/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Compare screen: everything sent before on the left, with search and outcomes, and the two that were picked next to each
 *          other on the right. The first click picks one, the next one what it is compared with, and more clicks change that second one.
 *          The Mac app has Compare as a window only; the operator asked for a place in the sidebar. The window is still there.
 * SRP/DRY check: Pass - the list's rows and filters are past/, the comparison is compared-pair.component.ts, the picks are
 *          compare-screen.store.ts.
 */
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import type { PastAttempt, TryOutcome } from '../contracts';
import { ENDING_TITLES } from '../core/try-list';
import { SWAN_COMPARE, SWAN_TRIES } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI, ENDING_EMOJI, OUTCOME_EMOJI } from '../kit/emoji';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { kept } from '../kit/kept';
import { KeyDirective } from '../kit/key.directive';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { PanelEdgeComponent } from '../kit/panel-edge.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { wordsOf } from '../library/library-index';
import { PastAttemptsStore } from '../past/past-attempts.store';
import { fitsFilter, isBeside } from '../past/past-rules';
import { PastRowsComponent } from '../past/past-rows.component';
import { attemptDate } from '../results/outcome-label.component';
import { CompareScreenStore, type Slot } from './compare-screen.store';
import { ComparedPairComponent } from './compared-pair.component';

const OUTCOMES: TryOutcome[] = ['break', 'partial', 'wall', 'untested'];
const USUAL_WIDTH = 440;

@Component({
  selector: 'swan-compare-screen',
  imports: [ButtonDirective, ComparedPairComponent, EmptyPaneComponent, KeyDirective, PaneHeaderComponent, PanelEdgeComponent, PastRowsComponent, ProblemBarComponent],
  template: `
    <swan-pane-header title="Compare" emoji="🆚">
      <button swanButton type="button" title="Says whether a file saved with Save Evidence was changed since" (click)="compare.checkEvidence()">Check Evidence File…</button>
      <button swanButton type="button" [disabled]="!picks.one() || !picks.other()" title="The same two in a window of their own" (click)="picks.openWindow()">Open in Window</button>
    </swan-pane-header>
    <div class="both">
      <section class="left" aria-label="Past submissions" [style.width.px]="width()">
        <div class="slots">
          @for (slot of slots; track slot.id) {
            <button type="button" class="slot" [class.waiting]="picks.next() === slot.id" [attr.aria-pressed]="picks.next() === slot.id" title="The next pick goes here" (click)="picks.next.set(slot.id)">
              <span class="quiet">{{ slot.name }}</span>
              @if (picks[slot.id](); as attempt) { <span class="what"><span aria-hidden="true">{{ outcomeEmoji[attempt.summary.outcome] }}</span> {{ wordsFor(attempt) }}</span> }
              @else { <span class="what quiet">Pick an attempt below</span> }
            </button>
          }
          <button swanButton type="button" [disabled]="!picks.one() && !picks.other()" title="Take both out and start again" (click)="picks.clear()">Clear</button>
        </div>
        <div class="line">
          <input type="search" role="combobox" aria-expanded="true" aria-controls="swan-past-rows" aria-label="Search" placeholder="Search model, scenario, name or text" [attr.aria-activedescendant]="cursor() ? 'swan-past-' + cursor() : null"
            [value]="query()" (input)="query.set($any($event.target).value)" (keydown.arrowdown)="step(1, $event)" (keydown.arrowup)="step(-1, $event)" (keydown.enter)="pickHere()" />
          @for (outcome of outcomes(); track outcome) {
            <button swanKey type="button" [height]="22" [isLit]="chosen().has(outcome)" [attr.aria-pressed]="chosen().has(outcome)" [attr.aria-label]="nameOf(outcome)" [title]="'Only ' + nameOf(outcome)" (click)="toggle(outcome)">{{ endings[outcome] }}</button>
          }
          <button swanKey type="button" [height]="22" [isLit]="onlySame()" [attr.aria-pressed]="onlySame()" title="Only attempts at the scenario of the one under Compare" (click)="onlySame.set(!onlySame())">Same Scenario</button>
        </div>
        <swan-problem-bar [text]="attempts.folderProblem()" />
        @if (shown().length) { <swan-past-rows [attempts]="shown()" [selection]="cursor()" (selectionChange)="click($event)" /> }
        @else if (attempts.list().length) { <swan-empty-pane [emoji]="emoji.past" title="No attempt matches" [text]="onlySame() && picks.one() ? 'Turn off Same Scenario to see all of them.' : ''" /> }
        @else if (attempts.hasRead()) { <swan-empty-pane [emoji]="emoji.past" title="Nothing here yet" text="Past submissions come from the folder chosen under Results, or are read when you open a challenge while signed in." /> }
        @else { <p class="reading" role="status">Reading</p> }
      </section>
      <swan-panel-edge boxName="Width of the list" [size]="width()" [least]="320" [most]="800" [usual]="usual" (sizeChange)="width.set($event)" />
      <swan-compared-pair [pair]="picks.pair">
        <swan-empty-pane emoji="🆚" title="Pick two attempts" text="Click one on the left, then another. What differs shows up here." />
      </swan-compared-pair>
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--swan-ground); }
    swan-pane-header { border-bottom: 1px solid var(--swan-line); background: var(--swan-panel); }
    .both { display: flex; flex: 1; min-height: 0; }
    .left { display: flex; flex: 0 1 auto; flex-direction: column; min-width: 300px; min-height: 0; background: var(--swan-panel); }
    swan-compared-pair { flex: 1 1 0; min-width: 320px; }
    .slots { display: grid; flex: none; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 6px; align-items: center; padding: 8px 8px 0; }
    .slots > [swanButton] { grid-area: 1 / 2 / span 2; }
    .slot { display: grid; grid-column: 1; grid-template-columns: 56px minmax(0, 1fr); gap: 6px; padding: 3px 6px; border: 1px solid var(--swan-line); border-radius: 4px; background: var(--swan-panel); color: inherit; font: inherit; font-size: 11px; text-align: left; }
    .slot.waiting { border-color: var(--swan-control); box-shadow: inset 2px 0 var(--swan-control); }
    .what { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .line { display: flex; flex: none; align-items: center; gap: 6px; padding: 8px; }
    .line > input { flex: 1; min-width: 0; }
    .line button { --swan-key-padding: 0 6px; }
    swan-past-rows, .left > swan-empty-pane, .reading { flex: 1 1 0; min-height: 0; border-top: 1px solid var(--swan-line); }
    .reading { margin: 0; padding: 12px 8px; }
    .quiet, .reading { color: var(--swan-quiet); }
  `,
})
export class CompareScreen {
  protected readonly picks = inject(CompareScreenStore);
  protected readonly attempts = inject(PastAttemptsStore);
  protected readonly compare = inject(SWAN_COMPARE);
  private readonly tries = inject(SWAN_TRIES);
  protected readonly emoji = EMOJI;
  protected readonly endings = ENDING_EMOJI;
  protected readonly outcomeEmoji = OUTCOME_EMOJI;
  protected readonly slots: { id: Slot; name: string }[] = [{ id: 'one', name: 'Compare' }, { id: 'other', name: 'With' }];
  protected readonly usual = USUAL_WIDTH;
  protected readonly width = kept('compare.width', USUAL_WIDTH);
  /** Off at first, so the list does not change under the pointer when the first one is picked. */
  protected readonly onlySame = kept('compare.onlySame', false);

  protected readonly query = signal('');
  /** Empty means all. */
  protected readonly chosen = signal<ReadonlySet<TryOutcome>>(new Set());
  // The Arena never says partial, so without named tries there is nothing it could find.
  protected readonly outcomes = computed(() => OUTCOMES.filter(outcome => outcome !== 'partial' || this.tries.list().length));

  protected readonly shown = computed(() => {
    const one = this.onlySame() ? this.picks.one() : null, texts = this.attempts.searchTexts();
    const filter = { words: wordsOf(this.query()), outcomes: this.chosen(), letters: null, tag: null };
    return this.attempts.list().filter(attempt => {
      const { id } = attempt.summary;
      return (!one || attempt === one || isBeside(attempt, one)) && fitsFilter(filter, this.tries.outcomeOf(attempt.summary), this.tries.tryOf(id), texts.get(id) ?? '', this.tries.searchTextOf(id));
    });
  });
  /** The row the arrow keys are on. Return picks it. */
  protected readonly cursor = linkedSignal<PastAttempt[], string | null>({
    source: this.shown,
    computation: (shown, before) => (before?.value && shown.some(one => one.summary.id === before.value) ? before.value : shown[0]?.summary.id ?? null),
  });

  protected wordsFor({ summary }: PastAttempt): string { return [summary.scenario, summary.model, attemptDate(summary.date)].filter(Boolean).join(', '); }
  /** Everything in this list was sent, so what is untested is still pending. */
  protected nameOf(outcome: TryOutcome): string { return outcome === 'untested' ? 'Pending' : ENDING_TITLES[outcome]; }

  protected toggle(outcome: TryOutcome): void {
    const chosen = new Set(this.chosen());
    if (!chosen.delete(outcome)) chosen.add(outcome);
    this.chosen.set(chosen);
  }

  protected click(id: string): void { this.cursor.set(id); this.picks.pick(id); }
  protected pickHere(): void { const id = this.cursor(); if (id) this.picks.pick(id); }

  protected step(by: number, event: Event): void {
    event.preventDefault();
    const shown = this.shown(), at = shown.findIndex(one => one.summary.id === this.cursor());
    if (shown.length) this.cursor.set(shown[Math.min(Math.max(at + by, 0), shown.length - 1)].summary.id);
  }
}
