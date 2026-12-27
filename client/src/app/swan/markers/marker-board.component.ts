/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Every marker of the scenario you are on, as keys in one narrow column. A line on top always says which box the next click
 *          goes into, and what the last click did is said at the foot, so that nothing you are about to click moves.
 * SRP/DRY check: Pass - MarkerBoardView, TargetLine, MarkerGroups and NoticeLine in MarkerBoardView.swift. State and clicks are the
 *          store's, the groups marker-group.component.ts.
 */
import { Component, DestroyRef, computed, inject, input } from '@angular/core';
import { SWAN_ARENA } from '../desk/tokens';
import { EMOJI } from '../kit/emoji';
import { IconComponent } from '../kit/icon.component';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { MarkerGroupComponent } from './marker-group.component';
import { MarkerStore } from './marker.store';

/** The page does not say when you go from one of its boxes to the next, so it is looked at now and then. */
const LOOK_MS = 1000;

@Component({
  selector: 'swan-marker-board',
  imports: [IconComponent, MarkerGroupComponent, PaneHeaderComponent],
  host: { role: 'region', 'aria-label': 'Markers', '(pointerenter)': 'store.refresh()' },
  template: `
    <swan-pane-header [emoji]="emoji" [title]="name()" [detail]="store.count() ? '' + store.count() : ''">
      <input type="search" placeholder="Find" aria-label="Find a marker" spellcheck="false" autocomplete="off" [value]="store.search()" (input)="find($event)" />
    </swan-pane-header>
    @let line = goes();
    <div class="target" [title]="line.lead + line.name + line.tail + line.tab">
      @if (line.isBox) { <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M6 2.500c1.200 0 2 .5 2 1.500 0-1 .8-1.500 2-1.500M8 4v8M6 13.500c1.200 0 2-.5 2-1.500 0 1 .8 1.500 2 1.500" /></svg> }
      @else { <swan-icon name="copy" [size]="12" /> }
      <span class="words">{{ line.lead }}</span><span class="box">{{ line.name }}</span><span class="words">{{ line.tail }}</span><span class="tab">{{ line.tab }}</span>
    </div>
    @if (store.shown()?.groups?.length) {
      @for (scenario of [name()]; track scenario) {
        <!-- Another scenario starts at the top. -->
        <div class="groups">
          @for (group of store.shown()!.groups; track group.kind) { <swan-marker-group [group]="group" [lookalikes]="store.shown()!.lookalikes" /> }
        </div>
      }
    } @else {
      <p class="none">{{ nothing() }}</p>
    }
    <div aria-live="polite">@if (store.notice(); as notice) { <p class="notice" [class.wrong]="notice.isProblem">{{ notice.text }}</p> }</div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; background: var(--swan-ground); }
    swan-pane-header { border-bottom: 1px solid var(--swan-line); }
    input { width: 110px; height: 20px; }
    .target { display: flex; align-items: center; flex: none; height: 23px; padding: 0 8px; border-bottom: 1px solid var(--swan-line); background: var(--swan-panel); color: var(--swan-quiet); font-size: 11px; white-space: pre; }
    .target > svg, .target > swan-icon { flex: none; margin-right: 5px; color: var(--swan-lit); }
    svg { fill: none; stroke: currentColor; stroke-width: 1.3; stroke-linecap: round; }
    .words { flex: none; }
    /* The names give way when they are long, never the word that says it is on the page. */
    .box, .tab { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    .box { color: var(--swan-text); font-weight: 500; }
    .tab { flex-shrink: 3; }
    .groups { display: flex; flex-direction: column; gap: 9px; flex: 1; min-height: 0; padding: 8px; overflow: hidden auto; }
    swan-marker-group { flex: none; }
    .none { display: grid; flex: 1; place-content: center; padding: 16px; color: var(--swan-quiet); text-align: center; }
    .notice { padding: 5px 8px; border-top: 1px solid var(--swan-line); background: var(--swan-panel); color: var(--swan-quiet); font-size: 11px; overflow-wrap: anywhere; user-select: text; }
    .wrong { color: var(--swan-problem); }
  `,
})
export class MarkerBoardComponent {
  /** The scenario's. */
  readonly name = input.required<string>();
  readonly screen = input.required<'arena' | 'chat'>();
  protected readonly store = inject(MarkerStore);
  private readonly arena = inject(SWAN_ARENA);
  protected readonly emoji = EMOJI.markers;

  protected readonly goes = computed(() => {
    const { kind, name } = this.store.target();
    if (kind === 'nowhere') return { isBox: false, lead: 'No box used yet, so a click copies', name: '', tail: '', tab: '' };
    // With several tabs it also says which one. The message box of Chat belongs to none.
    const isInTab = kind === 'page' || this.screen() === 'arena';
    return {
      isBox: true, lead: 'Goes into ', name, tail: kind === 'page' ? ', on the page' : '',
      tab: isInTab && this.arena.tabs().length > 1 ? `, in tab ${this.arena.front().title()}` : '',
    };
  });
  protected readonly nothing = computed(() => this.store.count() ? 'No marker has that in its name or job.'
    : this.store.shown() ? 'This scenario has no markers.' : `The markers of ${this.name()} are not known yet. Open its challenge on the page.`);

  constructor() {
    const timer = setInterval(() => void this.store.refresh(), LOOK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected find(event: Event): void { this.store.search.set((event.target as HTMLInputElement).value); }
}
