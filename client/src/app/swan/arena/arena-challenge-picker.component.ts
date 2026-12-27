/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: "All Challenges": the Arena's own list, so nobody pastes an address. Picking one opens it in the tab in front. It is MrGoose's
 *          challenge picker in this layout's look; the list, its order, its groups and its search are not written again.
 *          What the picker asks ContextStore for are the challenges already there. Here those are the ones open in the tabs, so
 *          the standard layout's store is never made.
 * SRP/DRY check: Pass - a face for ChallengePickerComponent. Reading the list is that class and electron/arena-catalog.cjs.
 */
import { Component, computed, inject, output } from '@angular/core';
import { ChallengePickerComponent } from '../../challenge-picker.component';
import { ContextStore } from '../../context.store';
import type { ArenaChallenge } from '../../models';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { PopoverComponent } from '../kit/popover.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { ArenaTabsStore } from './arena-tabs.store';
import { slugIn } from './challenge-address';

/** All that the picker reads of it. */
function challengesInTabs(): { challenges: () => { slug: string }[] } {
  const store = inject(ArenaTabsStore);
  return { challenges: computed(() => [...new Set(store.tabs().map(tab => tab.slug()).filter(Boolean))].map(slug => ({ slug }))) };
}

@Component({
  selector: 'swan-challenge-picker',
  imports: [ButtonDirective, IconComponent, PopoverComponent, ProblemBarComponent],
  providers: [{ provide: ContextStore, useFactory: challengesInTabs }],
  template: `
    <span #face><button swanButton type="button" title="Choose a challenge from the Arena's own list" aria-haspopup="dialog" [attr.aria-expanded]="open()" (click)="open.set(!open())"><swan-icon name="search" [size]="12" />All Challenges</button></span>
    <swan-popover [open]="open()" [anchor]="face" [width]="460" (openChange)="open.set($event)">
      <div class="top">
        <input #words type="search" placeholder="Search" aria-label="Search challenges" autocomplete="off" spellcheck="false" [value]="query()" (input)="query.set(words.value)" />
        <button swanButton type="button" [disabled]="reading()" (click)="refresh()">{{ reading() ? 'Reading the Arena…' : 'Refresh' }}</button>
      </div>
      @if (error()) { <swan-problem-bar [text]="error()" /> }
      <div class="list">
        @if (!rows().length && reading()) { <p role="status">Reading the list from the Arena. Its browser window may open.</p> }
        @for (group of groups(); track group.id) {
          <h3>{{ group.title }} <span>{{ group.rows.length }}</span></h3>
          @if (group.note) { <p>{{ group.note }}</p> }
          @for (one of group.rows; track one.id) {
            <button class="line" type="button" (click)="choose(one)">
              <span class="name">{{ one.name }}</span><span class="state">{{ progress(one) }}</span>
              <span class="facts">{{ facts(one) }}</span><span class="state">{{ added().has(one.id) ? 'Open in a tab' : '' }}</span>
            </button>
          }
        }
        @if (rows().length && !groups().length) { <p>Nothing matches “{{ query() }}”.</p> }
      </div>
      <div class="foot"><button swanButton look="plain" type="button" (click)="open.set(false); home.emit()">Show the Arena's own page of challenges</button></div>
    </swan-popover>
  `,
  styles: `
    :host { display: inline-flex; flex: none; }
    .top { display: flex; gap: 6px; padding: 8px; border-bottom: 1px solid var(--swan-line); }
    .top input { flex: 1; min-width: 0; }
    .list { max-height: min(460px, calc(100vh - 160px)); padding: 0 0 6px; overflow: hidden auto; }
    h3 { margin: 8px 8px 3px; color: var(--swan-quiet); font-size: 11px; }
    h3 span { font-weight: 400; }
    p { padding: 2px 8px 4px; color: var(--swan-quiet); }
    .line { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1px 12px; width: 100%; padding: 5px 8px; border: 0; border-top: 1px solid var(--swan-line); background: none; font: inherit; text-align: left; cursor: default; }
    .line:hover { background: var(--swan-ground); }
    .line:focus-visible { outline-offset: -2px; }
    .name { font-weight: 600; overflow-wrap: anywhere; }
    .facts, .state { color: var(--swan-quiet); font-variant-numeric: tabular-nums; }
    .state { text-align: right; }
    .foot { padding: 6px 8px; border-top: 1px solid var(--swan-line); }
  `,
})
export class ArenaChallengePickerComponent extends ChallengePickerComponent {
  /** The Arena's front page instead. */
  readonly home = output<void>();
  readonly chosen = output<string>();

  override choose(one: ArenaChallenge): void {
    const slug = slugIn(one.url);
    if (!slug) { this.error.set('The Arena gave no address for this challenge. Open it on the Arena\'s own page.'); return; }
    super.choose(one);
    this.chosen.emit(slug);
  }
}
