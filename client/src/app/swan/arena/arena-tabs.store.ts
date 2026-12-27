/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The tabs of the Arena, one for each try: their order, which one is in front, making, copying, moving and closing them,
 *          and keeping them between launches. A page is opened when its tab is first shown or used, never all of them at the start.
 *          What other screens get of the Arena goes through here (SWAN_ARENA). Nothing here can press Send.
 * SRP/DRY check: Pass - ArenaTabs.swift. One tab is arena-tab.ts, what tabs share arena-shared.ts. Lending the screen to a tab behind
 *          is not needed, because the main process clicks in Chrome itself.
 */
import { DestroyRef, Injectable, Injector, computed, effect, inject, signal, untracked } from '@angular/core';
import type { Answer, ArenaPane, ChallengeSlug, SwanArena, SwanTabId } from '../contracts';
import { fieldNames } from '../core/surfaces';
import { SWAN_BRIDGE, SWAN_DESK, SWAN_DIALOGS } from '../desk/tokens';
import { kept } from '../kit/kept';
import { ArenaShared } from './arena-shared';
import { ArenaTab, type TabWorld } from './arena-tab';
import { Trouble, isProblem, pause, problemOf } from './page-jobs';
import { MOST_TABS, unusedName, type Arrival, type KeptTab } from './tab-state';

interface Saved { front: SwanTabId; tabs: KeptTab[]; }
const FULL = `There are ${MOST_TABS} tabs already. Close one first.`;
/** How long a copy waits for its page, in steps of 100 ms. */
const MOST_STEPS = 900;
const LOOK_EVERY_MS = 3000;

@Injectable({ providedIn: 'root' })
export class ArenaTabsStore implements SwanArena {
  private readonly injector = inject(Injector);
  private readonly shared = inject(ArenaShared);
  private readonly dialogs = inject(SWAN_DIALOGS);
  private readonly world: TabWorld = { bridge: inject(SWAN_BRIDGE), dialogs: this.dialogs, shared: this.shared, injector: this.injector };
  private readonly saved = kept<Saved>('arena.tabs', { front: '', tabs: [] });

  /** Never empty. */
  private readonly list = signal<ArenaTab[]>(this.restore());
  private readonly frontId = signal(this.list().find(tab => tab.id === this.saved().front)?.id ?? this.list()[0].id);
  readonly tabs = this.list.asReadonly();
  readonly front = computed(() => this.list().find(tab => tab.id === this.frontId()) ?? this.list()[0]);
  readonly room = computed(() => MOST_TABS - this.list().length);
  readonly showsPage = this.shared.showsPage.asReadonly();
  /** The tab whose name is being changed. */
  readonly renaming = signal<SwanTabId | null>(null);
  private hasStarted = false;
  private isLooking = false;
  private watchers = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  /** Copies are made one after the other. */
  private copying: Promise<unknown> = Promise.resolve();

  constructor() {
    const stop = this.world.bridge.page.onState(state => this.list().find(tab => tab.id === state.tabId)?.heard(state));
    inject(DestroyRef).onDestroy(stop);
    effect(() => {
      const now: Saved = { front: this.front().id, tabs: this.list().map(tab => tab.kept()) };
      untracked(() => {
        this.saved.set(now);
        this.shared.forgetAllBut(new Set(now.tabs.flatMap(tab => tab.slug ?? [])));
      });
    });
    // On two screens Chrome shows the same tab as the app. When it cannot right now, nothing is lost: the next change does it.
    const open = computed(() => (this.shared.isApart && this.front().page() ? this.front().id : null));
    effect(() => { const tabId = open(); if (tabId) void this.world.bridge.page.bringForward({ tabId, quiet: true }); });
  }

  private restore(): ArenaTab[] {
    const { tabs } = this.saved(), usable = Array.isArray(tabs) ? tabs.filter(tab => typeof tab?.id === 'string').slice(0, MOST_TABS) : [];
    return (usable.length ? usable : [{ id: crypto.randomUUID() }]).map(tab => new ArenaTab(this.world, tab));
  }

  /** Opens the page of the tab in front. Called by whatever shows it. */
  start(): void {
    this.hasStarted = true;
    this.front().start();
  }

  find(id: SwanTabId): ArenaTab { return this.list().find(tab => tab.id === id) ?? this.front(); }

  // ── Making and moving ──

  toFront(id: SwanTabId): void {
    const tab = this.list().find(one => one.id === id);
    if (!tab) return;
    this.frontId.set(id);
    if (this.hasStarted) tab.start();
    // The sign-in happened on another tab since this page was opened.
    if (tab.isSignedOut && tab.challenge()?.signedIn) tab.loadAgain();
  }

  /** The one that many places to the right, going round at the end. */
  step(by: number): void {
    const all = this.list(), at = all.indexOf(this.front());
    this.toFront(all[(at + by + all.length) % all.length].id);
  }

  move(tab: ArenaTab, by: number): void {
    const all = [...this.list()], at = all.indexOf(tab), to = at + by;
    if (at < 0 || to < 0 || to >= all.length) return;
    [all[at], all[to]] = [all[to], all[at]];
    this.list.set(all);
  }

  /** Another tab at the end, at the same challenge as the one in front. */
  add(): void {
    const now = this.front();
    if (!this.room()) { now.problem.set(FULL); return; }
    const tab = this.insert({ id: crypto.randomUUID(), slug: now.slug() || undefined, scenario: now.scenarioId() || undefined, model: now.modelName() || undefined }, now.pane(), this.list().length);
    this.hasStarted = true;
    this.toFront(tab.id);
  }

  async open(slug: ChallengeSlug | null): Promise<Answer<{ tab: SwanTabId }>> {
    if (!this.room()) return { problem: FULL };
    const tab = this.insert({ id: crypto.randomUUID(), slug: slug ?? undefined }, 'brief', this.list().length);
    this.frontId.set(tab.id);
    this.hasStarted = true;
    const answer = await tab.goTo(slug);
    return isProblem(answer) ? answer : { tab: tab.id };
  }

  private insert(kept: KeptTab, pane: ArenaPane, at: number): ArenaTab {
    const tab = new ArenaTab(this.world, kept);
    tab.pane.set(pane);
    this.list.update(all => [...all.slice(0, at), tab, ...all.slice(at)]);
    return tab;
  }

  // ── Copies ──

  /** The same try in more tabs, right after this one: scenario, models, site and the text of every box. What goes wrong in one is
   *  said in that tab. Only texts are copied: nothing is sent. */
  async copy(source: ArenaTab, times: number): Promise<void> {
    if (!this.room()) { source.problem.set(FULL); return; }
    this.hasStarted = true;
    try { await this.ready(source); } catch (error) { source.problem.set(problemOf(error).problem); return; }
    if (source.page()?.slug) {
      // Something may have been typed on the page itself since it was read.
      const answer = await source.run(async job => ({ form: await source.readForm(job) }), true);
      if (isProblem(answer)) return;
      await source.look();
    }
    const start = this.list().indexOf(source);
    if (start < 0) return;
    const scenario = source.pageMatches() ? source.scenarioId() : source.form()?.scenario || source.scenarioId();
    const waiting = source.arrival, texts = textsOf(source);
    const arrival: Arrival = {
      model: source.modelName(), models: source.batch(), scenario, needsForm: false,
      texts: !texts.length && waiting?.needsForm && waiting.scenario === scenario ? waiting.texts : texts,   // a copy of a copy
    };
    const copies = Array.from({ length: Math.min(Math.max(times, 1), this.room()) }, (_, index) => {
      const { name: _name, id: _id, code: _code, ...same } = source.kept();
      const name = source.name() ? unusedName(source.name(), this.list().map(tab => tab.name())) : undefined;
      const tab = this.insert({ ...same, id: crypto.randomUUID(), name, scenario: scenario || undefined }, source.pane(), start + index + 1);
      tab.arrival = source.slug() ? { ...arrival } : null;
      return tab;
    });
    const work = this.copying.then(async () => {
      for (const tab of copies) try { await this.ready(tab); } catch (error) { if (!tab.isClosed() && !tab.problem()) tab.problem.set(problemOf(error).problem); }
    });
    this.copying = work;
    await work;
  }

  /** Opens a tab's page if it is not open yet, and waits until it is where it should be. */
  private async ready(tab: ArenaTab): Promise<void> {
    tab.start();
    let quiet = 0;
    for (let step = 0; step < MOST_STEPS; step += 1) {
      if (tab.isClosed()) throw new Trouble('That tab was closed.');
      if (!tab.arrival || tab.arrival.needsForm) { if (!tab.busy()) return; } else {
        const failed = tab.pageProblem();
        if (failed) throw new Trouble(`The Arena did not load: ${failed}`);
        // Nothing more will come, for example because the Arena shows its sign-in first.
        quiet = !tab.busy() && !tab.page()?.loading ? quiet + 1 : 0;
        if (quiet > 30) throw new Trouble(tab.problem() ?? `The page of tab ${tab.title()} does not show its challenge. Look at it; it may want a sign-in.`);
      }
      await pause(100);
    }
    throw new Trouble(`The page of tab ${tab.title()} did not finish loading. Look at it, then try again.`);
  }

  // ── Closing ──

  /** Asks first when something of the operator's would be lost. The last one stays. */
  async close(tab: ArenaTab): Promise<void> {
    if (this.list().length < 2) return;
    const reason = await tab.unsent();
    if (reason && await this.dialogs.ask({
      title: `Close ${tab.title()}?`, text: `${reason} Closing the tab lets go of it.`,
      buttons: [{ id: 'close', label: 'Close Tab', danger: true }, { id: 'keep', label: 'Keep It' }],
    }) !== 'close') return;
    const at = this.list().indexOf(tab);
    if (at < 0 || this.list().length < 2) return;
    const answer = await tab.end();
    if (isProblem(answer)) { tab.problem.set(answer.problem); return; }
    const wasFront = this.front() === tab;
    this.list.update(all => all.filter(one => one !== tab));
    if (wasFront) this.toFront(this.list()[Math.min(at, this.list().length - 1)].id);
  }

  // ── The screen ──

  toggleDrawer(): void {
    const { drawerOpen } = this.shared, pane = this.front().pane;
    // From anywhere else it opens the drawer rather than closing one that nobody sees.
    const isSeen = this.injector.get(SWAN_DESK).screen() === 'arena' && pane() === 'write' && drawerOpen();
    drawerOpen.set(!isSeen);
    pane.set('write');
  }

  setSimple(on: boolean): void {
    this.shared.simple.set(on);
    for (const tab of this.list()) void tab.hidePanels();
  }

  /** Looks every few seconds while something on the screen shows the tabs. Gives what ends it. */
  watch(): () => void {
    this.watchers += 1;
    this.timer ??= setInterval(() => void this.lookAtAll(), LOOK_EVERY_MS);
    return () => {
      this.watchers -= 1;
      if (this.watchers > 0 || this.timer === null) return;
      clearInterval(this.timer);
      this.timer = null;
    };
  }

  /** Looks at the pages that are open, one after the other, for their marks. It asks the Arena for nothing. */
  async lookAtAll(): Promise<void> {
    if (this.isLooking) return;
    this.isLooking = true;
    try { for (const tab of this.list()) await tab.look(); } finally { this.isLooking = false; }
  }

  onAttempts(listener: Parameters<SwanArena['onAttempts']>[0]): void { this.shared.onAttempts(listener); }
  onChallenge(listener: Parameters<SwanArena['onChallenge']>[0]): void { this.shared.onChallenge(listener); }
}

/** Every box with what it holds, drafts first, by its name. A menu that is not set is left out. */
function textsOf(tab: ArenaTab): Arrival['texts'] {
  const form = tab.form(), scenario = tab.formScenario();
  if (!form || !scenario) return [];
  return fieldNames(form, scenario).flatMap(({ box, name }, index) => {
    const text = tab.texts.textOf(form.fields[index]);
    return form.fields[index].kind === 'choice' && !text ? [] : [{ name, text }];
  });
}
