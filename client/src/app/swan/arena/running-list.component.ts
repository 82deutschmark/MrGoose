/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The list of what is running, on the Arena screen in place of a page: one row for every tab, newest first, with its
 *          number, name, scenario code, model, how it is doing, who opened it and who is at work in it. The tabs that assistants
 *          opened stand together under the assistant's name with a count, so that dozens of tabs behind the one in front can be
 *          seen at a glance. Clicking a row goes to that tab's page. Each group has a Close finished button and the top has
 *          Close all finished; both close only tabs whose run was submitted and that hold nothing unsent.
 *          Reads ArenaTabsStore (the tabs, whether this list shows, who opened a tab and who works in it). Writes nothing itself:
 *          showing and closing are the store's. Put on the screen by arena.screen.ts, which lays it over its two halves.
 *          Left out until the port knows sealed challenges: the small lock on a row at one.
 * SRP/DRY check: Pass - RunningList.swift. Looks only: the rows and words are running-rows.ts, the rule for closing is
 *          ArenaTabsStore.closeFinished, a tab's mark is tab-mark.component.ts. The row of tabs and the All Tabs menu stay in
 *          arena-tab-row.component.ts and are not replaced by this.
 */
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import type { ArenaTab } from './arena-tab';
import { ArenaTabsStore } from './arena-tabs.store';
import { RunningBoltComponent } from './running-bolt.component';
import { closedWords, peopleWords, runningColour, runningGroups, runningWords, tabsCount, type RunningGroup, type RunningRow } from './running-rows';
import { TabMarkComponent } from './tab-mark.component';

@Component({
  selector: 'swan-running-list',
  imports: [ButtonDirective, IconComponent, RunningBoltComponent, TabMarkComponent],
  host: { role: 'region', 'aria-label': 'What is running' },
  template: `
    <header class="head">
      <h2 class="title">What is running</h2>
      <span class="count">{{ count(store.tabs().length) }}, {{ running() }} running</span>
      @if (isClosing()) { <span class="turning" role="status" aria-label="Closing finished tabs"></span> }
      <span class="space"></span>
      <button swanButton type="button" title="Close every assistant's tab whose run was submitted and that holds nothing unsent. Your own tabs stay."
        [disabled]="isClosing() || !canClose(ofAssistants())" (click)="close(ofAssistants(), 'assistants')">Close all finished</button>
      <button swanButton type="button" title="Show the page of the tab in front again" (click)="store.showsList.set(false)">Back to the Page</button>
    </header>
    @if (said(); as sentence) { <p class="said" role="status"><swan-icon name="info" [size]="12" /><span>{{ sentence }}</span></p> }
    <div class="groups">
      @for (group of groups(); track group.id) {
        <section [attr.aria-label]="group.name + ', ' + count(group.rows.length)">
          <header class="group">
            @if (group.by !== null) { <swan-running-bolt /> }
            <h3>{{ group.name }}</h3>
            <span class="count">{{ count(group.rows.length) }}</span>
            <span class="space"></span>
            <button swanButton type="button" [title]="help(group)" [disabled]="isClosing() || !canClose(tabsOf(group))" (click)="close(tabsOf(group), group.whose)">Close finished</button>
          </header>
          @for (row of group.rows; track row.tab.id) {
            <div class="line">
              <button class="show" type="button" title="Show this tab's page" [attr.aria-label]="label(row)" (click)="store.toFront(row.tab.id)">
                <span class="number">{{ row.number }}</span>
                <!-- The name the tab was given. Without one the code says what it is, as in the row of tabs. -->
                <span class="name" [class.none]="!row.tab.name()" [class.front]="row.tab === store.front()">{{ row.tab.name() || 'no name' }}</span>
                <!-- The code and never the scenario's words. -->
                <span class="code">{{ row.tab.code() || 'no scenario' }}</span>
                <span class="model">{{ row.tab.modelName() || 'no model known' }}</span>
                <span class="state" [style.color]="colour(row.tab)"><swan-tab-mark [state]="row.tab.state()" /><span>{{ words(row.tab) }}</span></span>
                @if (store.worker(row.tab.id)) { <swan-running-bolt [filled]="true" /> }
                <span class="people">{{ people(row.tab) }}</span>
              </button>
              <!-- Asks first when the tab holds something, as the cross in the row of tabs does. -->
              <button class="close" type="button" aria-label="Close Tab" title="Close Tab" [disabled]="store.tabs().length === 1" (click)="store.close(row.tab)"><swan-icon name="cross" [size]="9" /></button>
            </div>
          }
        </section>
      }
    </div>
  `,
  styles: `
    /* Not see-through: the page of the tab in front stays underneath, so that it keeps working while this is up. */
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; background: var(--swan-panel); }
    .head { display: flex; flex: none; align-items: center; gap: 8px; padding: 8px 10px; }
    .title { font-size: 13px; }
    .count { color: var(--swan-quiet); font-variant-numeric: tabular-nums; white-space: nowrap; }
    .space { flex: 1 0 0; }
    .turning { flex: none; width: 12px; height: 12px; border: 2px solid var(--swan-line); border-top-color: var(--swan-control); border-radius: 50%; animation: turn .9s linear infinite; }
    @keyframes turn { to { transform: rotate(1turn); } }
    @media (prefers-reduced-motion: reduce) { .turning { animation-duration: 4s; } }
    .said { display: flex; flex: none; align-items: flex-start; gap: 6px; margin: 0; padding: 0 10px 6px; color: var(--swan-quiet); user-select: text; }
    .said swan-icon { margin-top: 2px; }
    .groups { flex: 1; min-height: 0; overflow: hidden auto; border-top: 1px solid var(--swan-line); }
    .group { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-bottom: 1px solid var(--swan-line); background: var(--swan-ground); }
    .line { display: flex; align-items: center; gap: 8px; padding: 0 10px; border-bottom: 1px solid color-mix(in srgb, var(--swan-line) 55%, transparent); }
    .line:hover { background: var(--swan-ground); }
    .show { display: flex; flex: 1; align-items: center; gap: 8px; min-width: 0; height: 26px; padding: 0; border: 0; background: none; text-align: left; cursor: default; }
    .show > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .number { flex: none; width: 32px; color: var(--swan-quiet); font-variant-numeric: tabular-nums; text-align: right; }
    .name { flex: 0 1 150px; min-width: 40px; }
    .name.none { color: var(--swan-quiet); }
    .name.front { font-weight: 600; }
    .code { flex: 0 1 120px; min-width: 40px; font-family: var(--swan-mono); }
    .model { flex: 0 2 170px; min-width: 0; color: var(--swan-quiet); }
    .state { display: flex; flex: 0 1 auto; align-items: center; gap: 4px; min-width: 150px; }
    .state > span { overflow: hidden; text-overflow: ellipsis; }
    .people { flex: 1 2 0; min-width: 0; color: var(--swan-quiet); }
    .close { display: inline-flex; flex: none; padding: 5px; border: 0; border-radius: 3px; background: none; color: var(--swan-quiet); opacity: 0; }
    .line:hover .close:not(:disabled), .close:focus-visible { opacity: 1; }
    .close:hover { background: var(--swan-line); }
    button:focus-visible { outline-offset: -2px; }
  `,
})
export class RunningListComponent {
  protected readonly store = inject(ArenaTabsStore);
  /** What the last press of a Close finished button did, in a sentence. */
  protected readonly said = signal<string | null>(null);
  protected readonly isClosing = signal(false);
  protected readonly count = tabsCount;

  protected readonly groups = computed(() => runningGroups(this.store.tabs(), tab => this.store.openedBy(tab)));
  protected readonly running = computed(() => this.store.tabs().filter(tab => tab.state() === 'running').length);
  protected readonly ofAssistants = computed(() => this.store.tabs().filter(tab => this.store.openedBy(tab.id) !== null));

  constructor() {
    // The marks are looked at every few seconds for as long as this shows, whatever else is on the screen.
    inject(DestroyRef).onDestroy(this.store.watch());
  }

  protected tabsOf(group: RunningGroup<ArenaTab>): ArenaTab[] { return group.rows.map(row => row.tab); }
  protected canClose(tabs: readonly ArenaTab[]): boolean { return tabs.some(tab => this.store.isSubmitted(tab)); }
  protected help(group: RunningGroup<ArenaTab>): string {
    return group.by === null ? 'Close those of your tabs whose run was submitted and that hold nothing unsent'
      : `Close the tabs ${group.name} opened whose run was submitted and that hold nothing unsent`;
  }

  protected words(tab: ArenaTab): string { return runningWords(tab.state(), tab.glance()); }
  protected colour(tab: ArenaTab): string { return runningColour(tab.state()); }
  protected people(tab: ArenaTab): string { return peopleWords(this.store.openedBy(tab.id), this.store.worker(tab.id), tab === this.store.front()); }
  protected label({ number, tab }: RunningRow<ArenaTab>): string {
    return `Tab ${number}, ${[tab.name(), tab.code() || 'no scenario', tab.modelName(), this.words(tab), this.people(tab)].filter(Boolean).join(', ')}`;
  }

  /** One press closes what can be closed and says what it did. A tab that stays says why by its own row. */
  protected async close(tabs: readonly ArenaTab[], whose: string): Promise<void> {
    if (this.isClosing()) return;
    this.isClosing.set(true);
    this.said.set(null);
    try {
      const closed = await this.store.closeFinished(tabs);
      const left = tabs.filter(tab => !tab.isClosed() && this.store.isSubmitted(tab)).length;
      this.said.set(closedWords(closed, left, whose));
    } finally { this.isClosing.set(false); }
  }
}
