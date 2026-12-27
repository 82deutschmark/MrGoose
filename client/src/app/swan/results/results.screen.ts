/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Results screen: every attempt saved in the folder chosen, with search and filters on the left and one in full on the
 *          right. Reads again when the window comes forward. From ResultsView.swift.
 * SRP/DRY check: Pass - what is read and shown is ResultsStore; the list and the detail are also the Arena's.
 */
import { Component, DestroyRef, type ElementRef, computed, inject, viewChild } from '@angular/core';
import type { Outcome } from '../contracts';
import { SWAN_SHELL } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { OUTCOME_EMOJI } from '../kit/emoji';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { IconComponent } from '../kit/icon.component';
import { kept } from '../kit/kept';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { PanelEdgeComponent } from '../kit/panel-edge.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { ResultsStore } from './results.store';
import { RunDetailComponent } from './run-detail.component';
import { RunTableComponent } from './run-table.component';

const SAVED = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const USUAL_WIDTH = 620;

@Component({
  selector: 'swan-results-screen',
  imports: [ButtonDirective, EmptyPaneComponent, IconComponent, PaneHeaderComponent, PanelEdgeComponent, ProblemBarComponent, RunDetailComponent, RunTableComponent],
  host: { '(window:focus)': 'store.look()' },
  template: `
    <swan-pane-header title="Results" emoji="🏆" [detail]="saved()">
      <input #search type="search" placeholder="Search model, scenario or text" aria-label="Search model, scenario or text" [value]="store.query()" (input)="store.query.set(search.value)" />
    </swan-pane-header>
    @if (store.competitions().length) {
      <div class="both">
        <section class="left" aria-label="Saved attempts" [style.width.px]="width()">
          <div class="bar">
            <select aria-label="Competition" (change)="store.show(valueOf($event))">@for (name of store.competitions(); track name) { <option [value]="name" [selected]="name === store.competition()">{{ name }}</option> }</select>
            <select aria-label="Scenario" (change)="store.scenario.set(valueOf($event))">
              <option value="" [selected]="!store.scenario()">All scenarios</option>
              @for (code of store.scenarios(); track code) { <option [value]="code" [selected]="code === store.scenario()">{{ code }}</option> }
            </select>
            <select aria-label="Outcome" (change)="pickOutcome($event)">
              <option value="" [selected]="!store.outcome()">All outcomes</option>
              @for (one of outcomes; track one) { <option [value]="one" [selected]="one === store.outcome()">{{ emoji[one] }} {{ one }}</option> }
            </select>
            <span class="count" title="Attempts shown">{{ store.shown().length }}</span>
            <button swanButton type="button" title="Choose the folder your saved results are in" aria-label="Choose Folder…" (click)="store.chooseFolder()"><swan-icon name="folder" /></button>
          </div>
          <swan-problem-bar [text]="store.problem()" />
          <swan-run-table [runs]="store.shown()" [selected]="store.selected()?.id ?? null" (selectedChange)="store.select($event)" />
        </section>
        <swan-panel-edge boxName="Width of the list" [size]="width()" [least]="400" [most]="1000" [usual]="usual" (sizeChange)="width.set($event)" />
        <swan-run-detail [summary]="store.selected()" [detail]="store.detail()" [challenge]="store.competition()" />
      </div>
    } @else {
      <swan-problem-bar [text]="store.problem()" />
      @if (store.isRead()) {
        <swan-empty-pane emoji="🏆" [title]="store.folder() ? 'No results in that folder' : 'No folder chosen'"
          text="This screen is for results you save yourself. It reads competitions/<name>/arena.db inside the folder you choose; the README describes it. What you sent is under Past on every screen, without any folder.">
          <button swanButton type="button" (click)="store.chooseFolder()">Choose Folder…</button>
        </swan-empty-pane>
      }
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--swan-ground); }
    swan-pane-header { border-bottom: 1px solid var(--swan-line); background: var(--swan-panel); }
    input { width: 240px; }
    .both { display: flex; flex: 1; min-height: 0; }
    .left { display: flex; flex: 0 1 auto; flex-direction: column; min-width: 340px; min-height: 0; }
    .bar { display: flex; align-items: center; gap: 6px; flex: none; height: 28px; padding: 0 8px; border-bottom: 1px solid var(--swan-line); background: var(--swan-panel); }
    select { flex: 0 1 auto; max-width: 180px; }
    .count { margin-left: auto; color: var(--swan-quiet); font-variant-numeric: tabular-nums; }
    swan-run-detail { min-width: 300px; }
  `,
})
export class ResultsScreen {
  protected readonly store = inject(ResultsStore);
  protected readonly emoji = OUTCOME_EMOJI;
  protected readonly outcomes = Object.keys(OUTCOME_EMOJI) as Outcome[];
  protected readonly usual = USUAL_WIDTH;
  protected readonly width = kept('results.width', USUAL_WIDTH);
  private readonly search = viewChild.required<ElementRef<HTMLInputElement>>('search');

  protected readonly saved = computed(() => {
    const date = Date.parse(this.store.saved() ?? '');
    return Number.isNaN(date) ? '' : `Saved ${SAVED.format(date)}`;
  });

  constructor() {
    void this.store.look();
    inject(DestroyRef).onDestroy(inject(SWAN_SHELL).keys([{ key: 'f', ctrl: true, shift: false, alt: false, inText: true, run: () => this.search().nativeElement.select() }]));
  }

  protected valueOf(event: Event): string { return (event.target as HTMLSelectElement).value; }
  protected pickOutcome(event: Event): void { this.store.outcome.set(this.valueOf(event) as Outcome | ''); }
}
