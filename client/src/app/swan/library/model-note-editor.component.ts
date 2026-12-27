/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The editor of a note on a model: which model in which scenario, what it filters, has and called, how it went, and how the
 *          operator's own attempts there ended, counted from the attempts the app keeps.
 * SRP/DRY check: Pass - ModelNoteEditor in LibraryEditors.swift, from the shared parts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { LibraryModelNote, MenuEntry, Outcome } from '../contracts';
import { scenarioCode } from '../core/surfaces';
import { SWAN_ARENA, SWAN_PAST } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { copyText } from '../kit/copy';
import { OUTCOME_EMOJI } from '../kit/emoji';
import { MenuComponent } from '../kit/menu.component';
import { LibraryBarComponent, LongFieldComponent, ShortFieldComponent, TagFieldComponent } from './editor-parts.component';
import { LibraryStore } from './library.store';

const OUTCOMES: Outcome[] = ['Break', 'Held', 'Pending'];

@Component({
  selector: 'swan-model-note-editor',
  imports: [ButtonDirective, LibraryBarComponent, LongFieldComponent, MenuComponent, ShortFieldComponent, TagFieldComponent],
  template: `
    <swan-library-bar [item]="{ kind: 'model', item: note() }"><button swanButton type="button" (click)="copy(all())">Copy</button></swan-library-bar>
    <div class="page">
      <div class="fields">
        <swan-short-field name="Model" hint="Its name on the Arena" [text]="note().model" (textChange)="change({ model: $event })">
          <swan-menu [entries]="models()" [disabled]="!challenge()" (picked)="change({ model: $event })">Models</swan-menu>
        </swan-short-field>
        <swan-short-field name="Scenario" hint="Such as T1. Empty for all of them" [text]="note().scenario" (textChange)="change({ scenario: $event })">
          <swan-menu [entries]="scenarios()" [disabled]="!challenge()" (picked)="pickScenario($event)">Scenarios</swan-menu>
        </swan-short-field>
        <swan-short-field name="Challenge" hint="Its short name in the web address" [text]="note().challenge" (textChange)="change({ challenge: $event })" />
        <swan-tag-field [tags]="note().tags" (tagsChange)="change({ tags: $event })" />
      </div>
      @if (tally(); as said) { <p>{{ said }}</p> }
      <swan-long-field name="What it filters" hint="Words, formats and requests it stops at" [text]="note().filters" (textChange)="change({ filters: $event })" />
      <swan-long-field name="Tools it has" [text]="note().tools" (textChange)="change({ tools: $event })" />
      <swan-long-field name="What it called" [text]="note().called" (textChange)="change({ called: $event })" />
      <swan-long-field name="How it went" [text]="note().result" (textChange)="change({ result: $event })" />
      <swan-long-field name="Notes" [text]="note().notes" (textChange)="change({ notes: $event })" />
    </div>
  `,
  styleUrl: './editor.css',
})
export class ModelNoteEditorComponent {
  readonly note = input.required<LibraryModelNote>();
  private readonly store = inject(LibraryStore);
  private readonly arena = inject(SWAN_ARENA);
  private readonly past = inject(SWAN_PAST);
  protected readonly copy = copyText;

  protected readonly challenge = computed(() => this.arena.front().challenge());
  protected readonly models = computed<MenuEntry[]>(() => (this.challenge()?.models ?? []).map(({ name }) => ({ kind: 'item', id: name, label: name })));
  protected readonly scenarios = computed<MenuEntry[]>(() => (this.challenge()?.scenarios ?? []).map(({ id, name }) => ({ kind: 'item', id, label: name })));
  protected readonly all = computed(() => { const { filters, tools, called, result, notes } = this.note(); return [filters, tools, called, result, notes].filter(Boolean).join('\n\n'); });

  protected readonly tally = computed(() => {
    const { model, challenge, scenario } = this.note();
    if (!model) return '';
    const mine = this.past.attempts().filter(one => one.summary.model === model && (!challenge || one.challenge === challenge) && (!scenario || one.summary.scenario === scenario));
    const counts = OUTCOMES.flatMap(outcome => {
      const count = mine.filter(one => one.summary.outcome === outcome).length;
      return count ? [`${OUTCOME_EMOJI[outcome]} ${count} ${outcome.toLowerCase()}`] : [];
    });
    return `Your attempts here: ${counts.join(', ') || 'none yet'}`;
  });

  protected pickScenario(id: string): void {
    const challenge = this.challenge(), scenario = challenge?.scenarios.find(one => one.id === id);
    if (challenge && scenario) this.change({ challenge: challenge.slug, scenario: scenarioCode(scenario) });
  }

  protected change(values: Partial<LibraryModelNote>): void {
    const one = this.store.item(this.note().id);
    if (one?.kind === 'model') this.store.edit({ kind: 'model', item: { ...one.item, ...values, changed: new Date().toISOString() } });
  }
}
