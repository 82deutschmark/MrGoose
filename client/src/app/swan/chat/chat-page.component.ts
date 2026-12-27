/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Arena page beside a conversation, with a bar on top: page, brief or attempts, the model under test, the newest outcome and
 *          the ways to another challenge. While it shows, the boxes on the page are read again and again, which asks the Arena
 *          for nothing. Brief and attempts lie over the page rather than in its place.
 * SRP/DRY check: Pass - ChatPage in ChatView.swift. Page, notices, replaced texts, brief, attempts and the list of challenges are the
 *          Arena's own components.
 */
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import type { MenuEntry, Segment } from '../contracts';
import { ArenaAttemptsComponent } from '../arena/arena-attempts.component';
import { ArenaBriefComponent } from '../arena/arena-brief.component';
import { ArenaChallengePickerComponent } from '../arena/arena-challenge-picker.component';
import { ArenaNoticesComponent } from '../arena/arena-notices.component';
import { ArenaPageComponent } from '../arena/arena-page.component';
import { ReplacedBarComponent } from '../arena/replaced-bar.component';
import { scenarioCode } from '../core/surfaces';
import { SWAN_ARENA } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI, OUTCOME_EMOJI } from '../kit/emoji';
import { MenuComponent } from '../kit/menu.component';
import { SegmentsComponent } from '../kit/segments.component';
import { SpinnerComponent } from '../models/spinner.component';
import { ChatArenaStore } from './chat-arena.store';
import { CheckBarComponent } from './check-bar.component';

const FOLLOW_EVERY = 1500;

@Component({
  selector: 'swan-chat-page',
  imports: [ArenaAttemptsComponent, ArenaBriefComponent, ArenaChallengePickerComponent, ArenaNoticesComponent, ArenaPageComponent, ButtonDirective, CheckBarComponent, MenuComponent, ReplacedBarComponent, SegmentsComponent, SpinnerComponent],
  template: `
    <div class="bar">
      <swan-segments boxName="View" [segments]="sides" [value]="side()" (valueChange)="turnTo($event)" />
      @if (tab().challenge()) { <swan-menu class="model" [help]="'The model you are testing. ' + broke + ' marks those you have broken on this scenario.'" [entries]="models()" [disabled]="chatArena.isBusy()" (picked)="tab().setUpModels([$event])"><span class="word">{{ model() || 'Pick a Model' }}</span></swan-menu> }
      <span class="space"></span>
      @if (chatArena.isBusy()) { <swan-spinner [size]="12" label="Working on the page" /> }
      @if (newest(); as last) { <span class="newest" title="Your newest attempt at this scenario">{{ last }}</span> }
      <button swanButton type="button" title="Read your newest attempts once. The assistant sees the latest with your next message." [disabled]="chatArena.isBusy() || !tab().challenge()" (click)="getResult()">Get Result</button>
      <button swanButton type="button" title="Read the challenge again" [disabled]="chatArena.isBusy() || !tab().challenge()" (click)="tab().refresh()">Refresh</button>
      <swan-challenge-picker (chosen)="tab().goTo($event)" (home)="tab().goTo(null)" />
    </div>
    <swan-arena-notices [tab]="tab().id" (attempts)="side.set('attempts')" />
    <swan-replaced-bar [tab]="tab().id" />
    @if (tab().form() && !tab().pageMatches() && !chatArena.isBusy()) {
      <div class="other"><span>The page is on another scenario.</span><button swanButton type="button" (click)="tab().switchPage()">Switch the Page</button></div>
    }
    @if (tab().pageMatches() && tab().form()?.fields?.length) { <swan-check-bar /> }
    <div class="pane">
      <swan-arena-page [tab]="tab().id" [attr.inert]="side() === 'page' ? null : ''" />
      @switch (side()) {
        @case ('brief') { <swan-arena-brief class="over" [tab]="tab().id" /> }
        @case ('attempts') { <swan-arena-attempts class="over" [tab]="tab().id" /> }
      }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; background: var(--swan-ground); }
    .bar { display: flex; flex: none; align-items: center; gap: 6px; min-height: 34px; padding: 0 8px; overflow-x: auto; border-bottom: 1px solid var(--swan-line); scrollbar-width: none; }
    .model { flex: 0 1 auto; min-width: 70px; max-width: 210px; }
    .word { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    .space { flex: 1 0 0; }
    .newest { flex: none; color: var(--swan-quiet); }
    .other { display: flex; flex: none; align-items: center; gap: 8px; padding: 8px; color: var(--swan-pending); }
    .pane { position: relative; flex: 1; min-height: 0; }
    swan-arena-page { height: 100%; }
    .over { position: absolute; inset: 0; overflow: auto; background: var(--swan-ground); }
  `,
})
export class ChatPageComponent {
  protected readonly chatArena = inject(ChatArenaStore);
  protected readonly tab = inject(SWAN_ARENA).front;
  protected readonly side = signal('page');
  protected readonly broke = OUTCOME_EMOJI.Break;
  protected readonly sides: Segment[] = [
    { id: 'page', label: '🦢 Page', help: 'The page, the brief, or your attempts' }, { id: 'brief', label: `${EMOJI.brief} Brief` }, { id: 'attempts', label: `${EMOJI.attempts} Attempts` },
  ];

  protected readonly model = computed(() => this.tab().glance()?.model || this.tab().models()[0] || '');
  protected readonly models = computed<MenuEntry[]>(() => {
    const id = this.tab().scenario()?.id ?? '';
    return [...this.tab().challenge()?.models ?? []].sort((one, other) => one.name.localeCompare(other.name))
      .map(({ name, broken }) => ({ kind: 'item', id: name, ticked: name === this.model(), label: broken.includes(id) ? `${name}  ${this.broke}` : name }));
  });
  /** Attempts name their scenario by its code. */
  protected readonly newest = computed(() => {
    const scenario = this.tab().scenario(), last = scenario && this.tab().attempts().find(one => one.summary.scenario === scenarioCode(scenario));
    return last ? `${OUTCOME_EMOJI[last.summary.outcome]} ${last.summary.outcome}` : null;
  });

  constructor() {
    let isReading = false;
    const follow = setInterval(async () => {
      if (isReading || document.hidden || this.chatArena.isBusy() || !this.tab().challenge()) return;
      isReading = true;
      try { await this.tab().readBoxes(); } finally { isReading = false; }
    }, FOLLOW_EVERY);
    inject(DestroyRef).onDestroy(() => clearInterval(follow));
  }

  protected turnTo(side: string): void {
    this.side.set(side);
    // Told to the tab too: there the operator sees whether an unclear send went in.
    if (side === 'attempts') this.tab().showPane('attempts');
  }

  protected getResult(): void {
    this.turnTo('attempts');
    void this.tab().readAttempts();
  }
}
