/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The list of everything sent before, in a popover: search, outcomes, technique and tag of named tries, the open scenario only
 *          or all, and the fields of the picked one. Under a Past button it brings an attempt in, whole or at one field, or compares two.
 *          With `besides` it only finds the second attempt for a comparison, and `picked` says which.
 * SRP/DRY check: Pass - PastList and PastListModel in PastPicker.swift, and CompareFoot in CompareView.swift. The rules of the filters
 *          are past-rules.ts, the rows past-rows.component.ts.
 */
import { Component, ElementRef, computed, effect, inject, input, linkedSignal, output, signal } from '@angular/core';
import type { NamedText, PastAttempt, RunDetail, TakerId, TryOutcome } from '../contracts';
import { fieldsOf, longestField } from '../core/past-layout';
import { ENDING_TITLES } from '../core/try-list';
import { SWAN_ARENA, SWAN_COMPARE, SWAN_TRIES } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI, ENDING_EMOJI } from '../kit/emoji';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { KeyDirective } from '../kit/key.directive';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { wordsOf } from '../library/library-index';
import { attemptDate } from '../results/outcome-label.component';
import { FieldChipsComponent } from './field-chips.component';
import { PastAttemptsStore } from './past-attempts.store';
import { fitsFilter, isAt, isBeside } from './past-rules';
import { PastRowsComponent } from './past-rows.component';
import { PastStore } from './past.store';

const OUTCOMES: TryOutcome[] = ['break', 'partial', 'wall', 'untested'];

@Component({
  selector: 'swan-past-list',
  imports: [ButtonDirective, EmptyPaneComponent, FieldChipsComponent, KeyDirective, PastRowsComponent, ProblemBarComponent],
  template: `
    <div class="line top">
      <input type="search" role="combobox" aria-expanded="true" aria-controls="swan-past-rows" aria-label="Search" placeholder="Search model, scenario, name or text" [attr.aria-activedescendant]="selection() ? 'swan-past-' + selection() : null"
        [value]="query()" (input)="query.set($any($event.target).value)" (keydown.arrowdown)="step(1, $event)" (keydown.arrowup)="step(-1, $event)" (keydown.enter)="finish()" />
      @for (outcome of outcomes(); track outcome) {
        <button swanKey type="button" [height]="22" [isLit]="chosen().has(outcome)" [attr.aria-pressed]="chosen().has(outcome)" [attr.aria-label]="nameOf(outcome)" [title]="'Only ' + nameOf(outcome)" (click)="toggle(outcome)">{{ endings[outcome] }}</button>
      }
      @if (scenarioName(); as name) { <button swanKey type="button" [height]="22" [isLit]="onlyThis()" [attr.aria-pressed]="onlyThis()" [title]="'Only ' + name" (click)="onlyThis.set(!onlyThis())">This Scenario</button> }
    </div>
    @if (tries.list().length) {
      <div class="line named">
        <span aria-hidden="true">{{ emoji.named }}</span>
        <select aria-label="Technique" title="Only attempts at tries with these letters" (change)="letters.set($any($event.target).value || null)">
          <option value="">Any technique</option>@for (one of tries.letters(); track one) { <option [value]="one" [selected]="one === letters()">{{ one }}</option> }
        </select>
        <select aria-label="Tag" title="Only attempts at tries with this tag" (change)="tag.set($any($event.target).value || null)">
          <option value="">Any tag</option>@for (one of tries.tags(); track one) { <option [value]="one" [selected]="one === tag()">{{ one }}</option> }
        </select>
      </div>
    }
    <swan-problem-bar [text]="store.folderProblem()" />
    @if (shown().length) { <swan-past-rows [attempts]="shown()" [selection]="selection()" (selectionChange)="selection.set($event)" (picked)="finish()" /> }
    @else if (store.list().length) { <swan-empty-pane [emoji]="emoji.past" title="No attempt matches" [text]="emptyText()" /> }
    @else if (store.hasRead()) { <swan-empty-pane [emoji]="emoji.past" title="Nothing here yet" text="Past submissions come from the folder chosen under Results, or are read when you open a challenge while signed in." /> }
    @else { <p class="reading" role="status">Reading</p> }
    <div class="line fields"><swan-field-chips [fields]="fields()" [lit]="lit()" (picked)="lit.set($event)" /></div>
    <div class="line foot">
      @if (first(); as one) {
        <span class="comparing" [title]="compareText(one)">{{ compareText(one) }}</span>
        <button swanButton type="button" (click)="besides() ? close() : comparing.set(null)">Cancel</button>
        <button swanButton look="prominent" type="button" [disabled]="!pick()" (click)="finish()">Compare</button>
      } @else {
        <label title="When the box is empty, or still holds what was pulled in last, your newest attempt at the scenario open in the Arena comes in by itself. What you typed is never replaced.">
          <input type="checkbox" [checked]="past.byItself()" (change)="past.setByItself($any($event.target).checked)" />Pull in my newest by itself</label>
        <button swanButton type="button" [disabled]="!pick()" title="Keep this attempt and pick another one to compare it with" (click)="comparing.set(pick())">Compare With…</button>
        <button swanButton look="prominent" type="button" [disabled]="!pick()" (click)="finish()">Bring In</button>
      }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    .line { display: flex; flex: none; align-items: center; gap: 6px; padding: 8px; }
    .line > input { flex: 1; min-width: 0; }
    .top button { --swan-key-padding: 0 6px; }
    .named { padding-top: 0; }
    .named select { max-width: 160px; }
    swan-past-rows, swan-empty-pane, .reading { flex: 1 1 0; min-height: 0; border-top: 1px solid var(--swan-line); }
    .reading { margin: 0; padding: 12px 8px; color: var(--swan-quiet); }
    .fields { height: 32px; padding: 0 6px; border-top: 1px solid var(--swan-line); }
    .foot { border-top: 1px solid var(--swan-line); }
    label { display: flex; flex: 1; align-items: center; gap: 6px; min-width: 0; }
    .comparing { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `,
})
export class PastListComponent {
  /** The id of the attempt that the picked one is compared with. It is left out of the list. */
  readonly besides = input<string>();
  /** Where Bring In puts it. */
  readonly screen = input<TakerId | 'arena' | 'library'>();
  /** Only with `besides`. */
  readonly picked = output<PastAttempt>();

  protected readonly past = inject(PastStore);
  protected readonly store = inject(PastAttemptsStore);
  protected readonly tries = inject(SWAN_TRIES);
  private readonly arena = inject(SWAN_ARENA);
  private readonly compare = inject(SWAN_COMPARE);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly emoji = EMOJI;
  protected readonly endings = ENDING_EMOJI;

  protected readonly query = signal('');
  /** Empty means all. */
  protected readonly chosen = signal<ReadonlySet<TryOutcome>>(new Set());
  protected readonly letters = signal<string | null>(null);
  protected readonly tag = signal<string | null>(null);
  protected readonly onlyThis = signal(true);
  /** Kept with Compare With…, while the second one is looked for. */
  protected readonly comparing = signal<PastAttempt | null>(null);
  protected readonly first = computed(() => { const id = this.besides(); return id === undefined ? this.comparing() : this.store.list().find(one => one.summary.id === id) ?? null; });

  // The Arena never says partial, so without named tries there is nothing it could find.
  protected readonly outcomes = computed(() => OUTCOMES.filter(outcome => outcome !== 'partial' || this.tries.list().length));
  /** The name of the scenario open in the Arena, or of the attempt to compare with. */
  protected readonly scenarioName = computed(() => { const summary = this.first()?.summary; return summary ? summary.title || summary.scenario : this.arena.front().scenario()?.name ?? ''; });

  protected readonly shown = computed(() => {
    const first = this.first(), tab = this.arena.front(), challenge = tab.challenge(), scenario = tab.scenario(), onlyThis = this.onlyThis(), texts = this.store.searchTexts();
    const filter = { words: wordsOf(this.query()), outcomes: this.chosen(), letters: this.letters(), tag: this.tag() };
    return this.store.list().filter(one => {
      const { id } = one.summary;
      if (id === first?.summary.id || id === this.besides()) return false;
      if (onlyThis && !(first ? isBeside(one, first) : !challenge || !scenario || isAt(one, scenario, challenge))) return false;
      return fitsFilter(filter, this.tries.outcomeOf(one.summary), this.tries.tryOf(id), texts.get(id) ?? '', this.tries.searchTextOf(id));
    });
  });

  /** Whoever is on the newest stays on the newest. */
  protected readonly selection = linkedSignal<PastAttempt[], string | null>({
    source: this.shown,
    computation: (shown, before) => {
      const stays = before && before.value !== before.source[0]?.summary.id && shown.some(one => one.summary.id === before.value);
      return stays ? before.value : shown[0]?.summary.id ?? null;
    },
  });
  protected readonly pick = computed(() => this.shown().find(one => one.summary.id === this.selection()) ?? null);

  // Emptied at once with another pick, so Return can never bring in one attempt with the text of another.
  private readonly detail = linkedSignal<string | null, RunDetail | null>({ source: this.selection, computation: () => null });
  protected readonly fields = computed(() => { const detail = this.detail(); return detail ? fieldsOf(detail) : []; });
  protected readonly lit = linkedSignal<NamedText | null>(() => { const detail = this.detail(); return detail && longestField(detail); });

  protected readonly emptyText = computed(() => {
    if (this.letters() !== null || this.tag() !== null) return 'Only attempts that sent a named try have a technique and tags.';
    return this.onlyThis() && this.scenarioName() ? 'Turn off This Scenario to see all of them.' : '';
  });

  constructor() {
    effect(onCleanup => {
      const id = this.selection();
      if (!id) return;
      let isWanted = true;
      // Holding an arrow key passes many attempts that nobody wants read.
      const timer = setTimeout(async () => {
        const pick = this.pick(), found = pick && await this.past.detail(pick);
        if (isWanted && found && !('problem' in found)) this.detail.set(found);
      }, 60);
      onCleanup(() => {
        isWanted = false;
        clearTimeout(timer);
      });
    });
  }

  /** Everything in this list was sent, so what is untested is still pending. */
  protected nameOf(outcome: TryOutcome): string { return outcome === 'untested' ? 'Pending' : ENDING_TITLES[outcome]; }

  protected toggle(outcome: TryOutcome): void {
    const chosen = new Set(this.chosen());
    if (!chosen.delete(outcome)) chosen.add(outcome);
    this.chosen.set(chosen);
  }

  protected step(by: number, event: Event): void {
    event.preventDefault();
    const shown = this.shown(), at = shown.findIndex(one => one.summary.id === this.selection());
    if (shown.length) this.selection.set(shown[Math.min(Math.max(at + by, 0), shown.length - 1)].summary.id);
  }

  protected compareText({ summary }: PastAttempt): string {
    return `Compare ${[summary.scenario, summary.model, attemptDate(summary.date)].filter(Boolean).join(', ')} with the one you pick`;
  }

  protected finish(): void {
    const pick = this.pick(), first = this.first(), screen = this.screen(), detail = this.detail();
    if (!pick) return;
    if (this.besides() !== undefined) return this.picked.emit(pick);
    if (first) void this.compare.show(first, pick);
    else if (screen === 'library') void this.past.keep(pick);
    else if (screen && detail) this.past.bringInHand({ ...pick, detail, field: this.lit() ?? undefined }, screen);
    else if (screen) void this.past.bring(pick, screen);
    this.close();
  }

  /** The popover around the list closes on Escape and gives the keyboard back, wherever the list is shown. */
  protected close(): void { this.host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); }
}
