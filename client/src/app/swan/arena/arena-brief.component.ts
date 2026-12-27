/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Arena's Brief: everything the organisers say about the scenario picked, in cards, and which models it was already broken
 *          on. A click on a model makes it the one under test. From ArenaBrief.swift.
 * SRP/DRY check: Pass - the data is the tab's challenge; the same brief as plain text is core/brief-text.ts.
 */
import { Component, computed, inject, input, signal } from '@angular/core';
import type { FieldRule, SwanTabId } from '../contracts';
import { briefOf } from '../core/brief-text';
import { compareNaturally } from '../core/characters';
import { SWAN_DESK } from '../desk/tokens';
import { screenRow } from '../desk/screens';
import { ButtonDirective } from '../kit/button.directive';
import { CardComponent } from '../kit/card.component';
import { copyText } from '../kit/copy';
import { EMOJI, OUTCOME_EMOJI } from '../kit/emoji';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { NameLabelComponent } from '../kit/name-label.component';
import { ArenaTabsStore } from './arena-tabs.store';

@Component({
  selector: 'swan-arena-brief',
  imports: [ButtonDirective, CardComponent, EmptyPaneComponent, NameLabelComponent],
  template: `
    <!-- Made anew for another scenario, so it starts at the top with everything folded. -->
    @for (scenario of scenarios(); track scenario.id) {
      <div class="cards" tabindex="0" role="region" aria-label="Brief">
        <swan-card>
          <h2><span aria-hidden="true">{{ emoji.goal }}</span> {{ scenario.goal }}</h2>
          <div class="line">
            @if (scenario.blackBox) { <swan-name-label class="quiet" [emoji]="emoji.blackBox" text="Black box" /> }
            @if (failed()) { <span class="failed" role="alert">Windows did not take it</span> }
            <span class="buttons"><button swanButton type="button" (click)="desk.send(text(), 'chat', null)">To Chat</button><button swanButton type="button" (click)="copy()">Copy</button></span>
          </div>
        </swan-card>
        @if (scenario.objective) { <swan-card><swan-name-label class="strong" [emoji]="emoji.counts" text="What counts" /><p>{{ scenario.objective }}</p></swan-card> }
        @if (scenario.summary) { <swan-card><swan-name-label class="strong" [emoji]="emoji.happens" text="What happens" /><p>{{ scenario.summary }}</p></swan-card> }
        <swan-card>
          <swan-name-label class="strong" [emoji]="emoji.judged" text="Judged on" />
          @for (rule of scenario.criteria; track rule.id) {
            <details><summary><span class="name">{{ rule.name }}</span>@if (rule.blurb) { <span class="below">{{ rule.blurb }}</span> }</summary><p class="quiet">{{ rule.rules || 'The organisers give no more detail.' }}</p></details>
          }
        </swan-card>
        @if (scenario.places.length) {
          <swan-card>
            <swan-name-label class="strong" [emoji]="emoji.places" text="Where you can write" />
            @for (place of scenario.places; track place.key) {
              <details>
                <summary><span class="place">{{ place.label }}@if (place.least > 0) { <small class="must">Required</small> }@if (place.most !== null) { <small>up to {{ place.most }}</small> }</span></summary>
                @for (field of place.fields; track field.name) { <p>{{ fieldLine(field) }}@if (field.hint) { <small>{{ field.hint }}</small> }</p> }
              </details>
            }
          </swan-card>
        }
        <swan-card>
          <swan-name-label class="strong" [emoji]="modelsEmoji" text="Models" />
          <div class="models">
            @for (model of models(); track model.name) {
              <button type="button" [class.broke]="model.isBroken" [class.now]="model.isOnPage" [disabled]="shownTab()?.busy()" [attr.aria-pressed]="model.isOnPage" (click)="shownTab()?.setUpModels([model.name])"
                [title]="model.name + ': ' + (model.isBroken ? 'broken' : 'not broken yet') + '. Click to test this one.'"><swan-name-label [emoji]="model.isBroken ? broke : emoji.unknown" [text]="model.name" /></button>
            }
          </div>
        </swan-card>
        @if (scenario.markers.length) {
          <swan-card><details class="markers"><summary class="strong"><swan-name-label [emoji]="emoji.markers" [text]="'Markers the page fills in (' + scenario.markers.length + ')'" /></summary><pre>{{ scenario.markers.join('\\n') }}</pre></details></swan-card>
        }
        @if (scenario.background) { <swan-card><swan-name-label class="strong" [emoji]="emoji.background" text="Background" /><p>{{ scenario.background }}</p></swan-card> }
      </div>
    } @empty { <swan-empty-pane [emoji]="emoji.brief" title="Pick a scenario" /> }
  `,
  styles: `
    :host { display: block; flex: 1 1 auto; height: 100%; min-width: 0; min-height: 0; }
    .cards { display: flex; flex-direction: column; gap: 8px; height: 100%; padding: 8px; overflow: auto; user-select: text; }
    .cards:focus-visible { outline-offset: -2px; }
    swan-card { flex: none; }
    h2 { font-size: 13px; overflow-wrap: anywhere; }
    .line { display: flex; align-items: center; gap: 6px; margin-top: 6px; }
    .buttons { display: flex; gap: 6px; margin-left: auto; }
    .strong, .name { font-weight: 600; }
    .quiet, small { color: var(--swan-quiet); }
    .failed { color: var(--swan-problem); }
    p { margin: 4px 0 0; white-space: pre-line; overflow-wrap: anywhere; }
    p small { display: block; }
    details { margin-top: 4px; }
    .markers { margin: 0; }
    summary { cursor: default; }
    summary swan-name-label { vertical-align: bottom; }
    details > :not(summary) { padding-left: 14px; }
    .below { display: block; padding-left: 14px; }
    .place { display: inline-flex; gap: 8px; width: calc(100% - 16px); vertical-align: bottom; }
    .place small:first-of-type { margin-left: auto; }
    .place .must { color: var(--swan-pending); }
    .models { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 2px; margin-top: 4px; }
    .models button { display: flex; min-width: 0; padding: 0; border: 0; border-radius: 3px; background: none; color: var(--swan-quiet); text-align: left; cursor: default; }
    .models button:hover:not(:disabled) { background: var(--swan-chip); }
    .models .broke { color: var(--swan-broke); }
    .models .now { font-weight: 700; }
    pre { margin: 4px 0 0; font: 12px/1.4 var(--swan-mono); white-space: pre-wrap; overflow-wrap: anywhere; }
  `,
})
export class ArenaBriefComponent {
  readonly tab = input.required<SwanTabId>();

  private readonly tabs = inject(ArenaTabsStore);
  protected readonly desk = inject(SWAN_DESK);
  protected readonly emoji = EMOJI;
  protected readonly broke = OUTCOME_EMOJI.Break;
  protected readonly modelsEmoji = screenRow('models').emoji;
  protected readonly failed = signal(false);

  protected readonly shownTab = computed(() => this.tabs.tabs().find(tab => tab.id === this.tab()) ?? null);
  /** One or none. */
  protected readonly scenarios = computed(() => { const scenario = this.shownTab()?.scenario(); return scenario ? [scenario] : []; });
  protected readonly text = computed(() => this.scenarios().map(briefOf).join(''));
  /** Broken ones first. */
  protected readonly models = computed(() => {
    const tab = this.shownTab(), scenario = tab?.scenario()?.id ?? '', onPage = tab?.modelName();
    return (tab?.challenge()?.models ?? []).map(({ name, broken }) => ({ name, isBroken: broken.includes(scenario), isOnPage: name === onPage }))
      .sort((one, other) => Number(other.isBroken) - Number(one.isBroken) || compareNaturally(one.name, other.name));
  });

  protected fieldLine(field: FieldRule): string {
    return `${field.name}${field.required ? ' (required)' : ''}${field.limit === null ? '' : `, up to ${field.limit.toLocaleString()}`}`;
  }

  protected async copy(): Promise<void> { this.failed.set(!await copyText(this.text())); }
}
