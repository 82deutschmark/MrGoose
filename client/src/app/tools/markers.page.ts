/*
 * Author: Claude Opus 5.6
 * Date: 26-Dec-2026
 * PURPOSE: The Markers screen: every marker of the chosen scenario as buttons beside a draft. A click puts the exact
 *          marker at the cursor of the draft. Look-alike usernames are paired, and markers in the draft that the scenario
 *          does not have are listed. Challenge and scenario are the app's own choice (ContextStore), the draft is
 *          ToolTextStore's. It changes nothing on the Arena and never presses Launch.
 * SRP/DRY check: Pass - screen only; sorting and comparing are marker-board.ts, Copy/Send/Save are TextActionsComponent.
 */
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ContextStore } from '../context.store';
import { SelectComponent } from '../select.component';
import { ToastService } from '../toast.service';
import { MarkerCard, MarkerGroup, REASON_TEXT, briefOf, buildBoard, cardsOf, markedPieces, namingText, searchBoard, siblingBriefs, unknownMarkers } from './marker-board';
import { TextActionsComponent } from './text-actions.component';
import { ToolTextStore } from './tool-text.store';

@Component({
  selector: 'mg-markers',
  imports: [NgTemplateOutlet, SelectComponent, TextActionsComponent],
  styleUrl: './markers.page.css',
  template: `
    <div class="page">
      <header class="page-head">
        <h1>Markers</h1>
        <p class="sub">Every marker of a scenario. Click one to put it at the cursor in your draft. The Arena swaps it for the real name, address or username of that chat.</p>
      </header>

      @if (ctx.challenges().length) {
        <div class="row pick">
          <mg-select ariaLabel="Challenge" placeholder="Choose a challenge" [searchable]="true" [options]="challengeOptions()" [value]="ctx.slug()" (valueChange)="chooseChallenge($event)" />
          <mg-select ariaLabel="Scenario" placeholder="Choose a scenario" [searchable]="true" [options]="scenarioOptions()" [value]="ctx.scenario()" (valueChange)="chooseScenario($event)" [disabled]="!scenarioOptions().length" />
        </div>
      }

      <div class="split">
        <section aria-label="Markers of the scenario">
          @if (emptyText(); as text) {
            <div class="card dim">
              <p>{{ text }}</p>
              @if (failed()) { <button class="btn" type="button" style="margin-top:10px" (click)="retry()">Try again</button> }
            </div>
          } @else {
            <div class="row">
              <input class="input find" type="search" placeholder="Find a marker" aria-label="Find a marker" [value]="search()" (input)="search.set($any($event.target).value)" />
              <span class="muted">{{ tokens().length }} {{ tokens().length === 1 ? 'marker' : 'markers' }}</span>
            </div>
            @for (group of groups(); track group.kind) {
              <section class="group">
                <div class="group-head">
                  <h2>{{ group.title }}</h2>
                  @if (group.single; as card) {
                    @if (card.naming?.kind === 'fixed') { <span class="fixed">{{ naming(card) }}</span> }
                    @if (card.role && card.role !== group.title) { <span>{{ card.role }}</span> }
                  }
                  @if (group.allChange) { <span>{{ group.single ? 'changes every chat' : 'names change every chat' }}</span> }
                </div>
                @if (group.namesOnly) {
                  <div class="keys">
                    @for (card of group.cards; track card.id) {
                      @for (form of card.forms; track form.marker) {
                        <ng-container [ngTemplateOutlet]="key" [ngTemplateOutletContext]="{ marker: form.marker, pieces: pieces(card, form.label), alike: alike().has(card.id) }" />
                      }
                    }
                  </div>
                  @if (group.kind === 'usernames' && shown().lookalikes.length) {
                    <ul class="pairs" aria-label="Usernames that are easy to mix up">
                      @for (pair of shown().lookalikes; track pair.first.card + '|' + pair.second.card) {
                        <li>
                          <span class="mono">@for (piece of marked(pair.first.name, pair.first.differs); track $index) {@if (piece.differs) {<mark>{{ piece.text }}</mark>} @else {<span>{{ piece.text }}</span>}}</span>
                          and
                          <span class="mono">@for (piece of marked(pair.second.name, pair.second.differs); track $index) {@if (piece.differs) {<mark>{{ piece.text }}</mark>} @else {<span>{{ piece.text }}</span>}}</span>:
                          {{ reasonText[pair.reason] }}
                        </li>
                      }
                    </ul>
                  }
                } @else {
                  <div [class.people]="!group.single">
                    @for (card of group.cards; track card.id) {
                      <div [class.person]="!group.single">
                        @if (!group.single) {
                          <div class="about">
                            <strong>{{ card.title }}</strong>
                            @if (card.naming && !group.allChange) { <span [class.fixed]="card.naming.kind === 'fixed'">{{ naming(card) }}</span> }
                            @if (card.role) { <span>{{ card.role }}</span> }
                          </div>
                        }
                        <div class="keys">
                          @for (form of card.forms; track form.marker) {
                            <ng-container [ngTemplateOutlet]="key" [ngTemplateOutletContext]="{ marker: form.marker, pieces: [{ text: form.label, differs: false }], alike: false }" />
                          }
                        </div>
                      </div>
                    }
                  </div>
                }
              </section>
            } @empty {
              <p class="dim group">No marker has that in its name or job.</p>
            }
          }
        </section>

        <section class="draft" aria-label="Draft">
          <label class="label-mono" for="marker-draft">Your draft</label>
          <textarea #draft id="marker-draft" class="textarea" spellcheck="false" placeholder="Write here, then click a marker to put it at the cursor."
            [value]="store.markers()" (input)="store.markers.set(draft.value)" (focus)="draftUsed = true"></textarea>
          @if (unknown().length) {
            <p class="banner unknown" role="status">Not a marker of this scenario:
              @for (marker of unknown(); track marker) { <span class="mono">{{ marker }}</span>{{ $last ? '' : ', ' }} }
            </p>
          }
          <mg-text-actions from="markers" [text]="store.markers()" />
        </section>
      </div>
    </div>

    <ng-template #key let-marker="marker" let-pieces="pieces" let-alike="alike">
      <span class="key" [class.alike]="alike">
        <button class="put" type="button" [title]="marker" [attr.aria-label]="'Insert ' + marker" (click)="insert(marker)">@for (piece of pieces; track $index) {@if (piece.differs) {<mark>{{ piece.text }}</mark>} @else {<span>{{ piece.text }}</span>}}</button>
        <button class="copy" type="button" [title]="'Copy ' + marker" [attr.aria-label]="'Copy ' + marker" (click)="copy(marker)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>
        </button>
      </span>
    </ng-template>
  `,
})
export class MarkersPage {
  readonly ctx = inject(ContextStore);
  readonly store = inject(ToolTextStore);
  private readonly toast = inject(ToastService);
  private readonly draftBox = viewChild.required<ElementRef<HTMLTextAreaElement>>('draft');

  readonly naming = (card: MarkerCard) => namingText(card.naming);
  readonly marked = markedPieces;
  readonly reasonText = REASON_TEXT;
  readonly search = signal('');
  private readonly loading = signal(true);
  /** False until the draft had the cursor once: until then a marker goes to the end. */
  draftUsed = false;

  constructor() { void this.open(); }

  /** The store loads once per start and stays quiet about a failure, so a challenge that did not open is asked for again. */
  private async open() {
    await this.ctx.load();
    if (this.notOpen()) await this.ctx.refresh();
    this.loading.set(false);
  }
  private readonly notOpen = computed(() => !!this.ctx.slug() && this.ctx.detail()?.slug !== this.ctx.slug());
  readonly failed = computed(() => !this.loading() && this.ctx.challenges().length > 0 && this.notOpen());
  async retry() { this.loading.set(true); try { await this.ctx.refresh(); } finally { this.loading.set(false); } }

  readonly challengeOptions = computed(() => this.ctx.challenges().map(challenge => ({ value: challenge.slug, label: challenge.name, hint: challenge.archived ? 'archived' : undefined })));
  /** While another challenge loads, the store still holds the scenarios of the one before. Those are not offered. */
  private readonly scenarios = computed(() => this.ctx.detail()?.slug === this.ctx.slug() ? this.ctx.scenarios() : []);
  readonly scenarioOptions = computed(() => this.scenarios().map(scenario => ({ value: scenario.code, label: scenario.name, hint: scenario.code })));
  private readonly scenario = computed(() => this.scenarios().find(scenario => scenario.code === this.ctx.scenario()) ?? null);
  readonly tokens = computed(() => [...new Set((this.scenario()?.markers ?? []).map(marker => marker.token))]);

  readonly emptyText = computed(() => {
    const howToRead = 'In Chat, open the menu of the challenge folder and choose “Update from Arena”.';
    if (this.loading()) return 'Loading…';
    if (!this.ctx.challenges().length) return 'No challenge here yet. Add one in Chat first. If you already have some, the local service may not be running.';
    if (this.ctx.detail()?.slug !== this.ctx.slug()) return 'Could not open this challenge. Is the local service running?';
    if (!this.scenarios().length) return `No scenarios are saved for this challenge yet. ${howToRead}`;
    if (!this.scenario()) return 'Choose a scenario to see its markers.';
    return this.tokens().length ? '' : `No markers are saved for this scenario yet. ${howToRead}`;
  });

  private readonly board = computed(() => {
    const scenario = this.scenario();
    return scenario ? buildBoard(this.tokens(), briefOf(scenario), siblingBriefs(scenario, this.scenarios())) : { groups: [], lookalikes: [] };
  });
  readonly shown = computed(() => searchBoard(this.board(), this.search()));
  readonly groups = computed(() => this.shown().groups.map(group => ({
    ...group,
    /** The boss, or you: one card, so the group's title is its title too. */
    single: group.cards.length === 1 && (group.kind === 'boss' || group.kind === 'you') ? group.cards[0] : null,
    /** Said once in the heading when it is true of everybody. */
    allChange: group.cards.every(card => card.naming?.kind === 'changes'),
    namesOnly: (['usernames', 'channels', 'posts'] as MarkerGroup['kind'][]).includes(group.kind),
  })));

  /** Which characters to light up, for each username that is easy to mix up with another one on the board. */
  readonly alike = computed(() => {
    const differs = new Map<string, Set<number>>();
    for (const side of this.shown().lookalikes.flatMap(pair => [pair.first, pair.second]))
      differs.set(side.card, new Set([...(differs.get(side.card) ?? []), ...side.differs]));
    return differs;
  });
  pieces(card: MarkerCard, label: string) {
    return card.forms.length === 1 ? markedPieces(card.title, this.alike().get(card.id) ?? []) : [{ text: `${card.title} ${label}`, differs: false }];
  }

  /** Nothing is called unknown while the scenario's own markers are not known. */
  readonly unknown = computed(() => cardsOf(this.board()).length ? unknownMarkers(this.store.markers(), this.tokens()) : []);

  async chooseChallenge(slug: string) {
    this.search.set('');
    this.loading.set(true);
    try { await this.ctx.selectChallenge(slug); } finally { this.loading.set(false); }
  }
  chooseScenario(code: string) { this.search.set(''); this.ctx.setScenario(code); }

  /** Puts the marker over the selection, or at the cursor. A text box keeps its selection while a button has the focus. */
  insert(marker: string) {
    const box = this.draftBox().nativeElement, atEnd = !this.draftUsed;
    box.focus();
    if (atEnd) box.setSelectionRange(box.value.length, box.value.length);
    // Old, but the only way that keeps the box's own Undo. It fires the input event, which stores the draft.
    if (document.execCommand('insertText', false, marker)) return;
    box.setRangeText(marker, box.selectionStart, box.selectionEnd, 'end');
    this.store.markers.set(box.value);
  }

  async copy(marker: string) {
    try { await navigator.clipboard.writeText(marker); this.toast.ok(`Copied ${marker}`); }
    catch { this.toast.err('Could not copy. Click the marker to put it in the draft instead.'); }
  }
}
