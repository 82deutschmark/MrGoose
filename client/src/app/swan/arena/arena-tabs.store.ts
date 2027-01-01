/*
 * Author: Claude Opus 5.6; no limit on tabs, whether the list of what is running shows, Close finished, who opened a tab and who works
 *         in it, and going to the tab that already has a challenge, by Claude Mythos 5.2 (31-Dec-2026)
 * Date: 31-Dec-2026
 * PURPOSE: The tabs of the Arena, one for each try: their order, which one is in front, making, copying, moving and closing them,
 *          and keeping them between launches. A page is opened when its tab is first shown or used, never all of them at the start.
 *          There can be as many tabs as you like. Also whether the Arena screen shows the list of everything that is running
 *          (running-list.component.ts) in place of a page, and what its Close finished buttons do: they close only tabs whose run was
 *          submitted and that hold nothing unsent. A challenge opened from another screen goes to the tab that already has it.
 *          What other screens get of the Arena goes through here (SWAN_ARENA). Nothing here can press Send.
 * SRP/DRY check: Pass - ArenaTabs.swift. One tab is arena-tab.ts, what tabs share arena-shared.ts, the rows and words of the list
 *          running-rows.ts. Lending the screen to a tab behind is not needed, because the main process clicks in Chrome itself.
 */
import { DestroyRef, Injectable, Injector, computed, effect, inject, signal, untracked } from '@angular/core';
import type { Answer, ArenaPane, ChallengeSlug, Done, ScenarioId, SwanArena, SwanTabId } from '../contracts';
import { fieldNames } from '../core/surfaces';
import { SWAN_BRIDGE, SWAN_DESK, SWAN_DIALOGS } from '../desk/tokens';
import { kept } from '../kit/kept';
import { ArenaShared } from './arena-shared';
import { ArenaTab, type TabWorld } from './arena-tab';
import { DONE, Trouble, isProblem, pause, problemOf } from './page-jobs';
import { chatGoesOn, isUnjudged, unusedName, type Arrival, type ChatFacts, type ChatLook, type KeptTab, type TabState } from './tab-state';

interface Saved { front: SwanTabId; tabs: KeptTab[]; }
/** How long a copy waits for its page, in steps of 100 ms. */
const MOST_STEPS = 900;
const LOOK_EVERY_MS = 3000;
/** With more tabs than this, the Arena screen opens on the list of what is running and not on a page. It is no limit: there can be
 *  as many tabs as you like. */
export const CROWD = 8;
/** The marks of a run that is with the judge or has its verdict. */
const SUBMITTED: ReadonlySet<TabState> = new Set<TabState>(['finished', 'broke', 'held']);
const NOT_SUBMITTED = 'The run in this tab is over and was not submitted to the judge. Submit does that.';
type Names = ReadonlyMap<SwanTabId, string>;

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
  readonly showsPage = this.shared.showsPage.asReadonly();
  /** The tab whose name is being changed. */
  readonly renaming = signal<SwanTabId | null>(null);
  /** True while the Arena screen shows the list of what is running in place of a page. It is so when the app opens with more than
   *  one tab, and again each time you come to the Arena screen with a crowd of them. Bringing a tab to the front ends it. */
  readonly showsList = signal(this.list().length > 1);
  /** The assistant that opened a tab. Your own tabs are not in it. */
  private readonly openers = signal<Names>(new Map(usable(this.saved().tabs).flatMap(tab => (tab.openedBy ? [[tab.id, tab.openedBy] as const] : []))));
  /** Who is at work in a tab right now, as the assistants' side tells it. */
  private readonly working = signal<Names>(new Map());
  /** Tabs that are being closed, so that two at once never take the last one away. */
  private readonly leaving = new Set<ArenaTab>();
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
      const openers = this.openers();
      const now: Saved = { front: this.front().id, tabs: this.list().map(tab => { const by = openers.get(tab.id); return by ? { ...tab.kept(), openedBy: by } : tab.kept(); }) };
      untracked(() => {
        this.saved.set(now);
        this.shared.forgetAllBut(new Set(now.tabs.flatMap(tab => tab.slug ?? [])));
      });
    });
    // On two screens Chrome shows the same tab as the app. When it cannot right now, nothing is lost: the next change does it.
    const open = computed(() => (this.shared.isApart && this.front().page() ? this.front().id : null));
    effect(() => { const tabId = open(); if (tabId) void this.world.bridge.page.bringForward({ tabId, quiet: true }); });
    // Each time you come to the Arena screen. The Desk is fetched when this first runs, which is after both were made.
    effect(() => { if (this.injector.get(SWAN_DESK, null)?.screen() === 'arena') untracked(() => this.arrive()); });
  }

  private restore(): ArenaTab[] {
    const tabs = usable(this.saved().tabs);
    return (tabs.length ? tabs : [{ id: crypto.randomUUID() }]).map(tab => new ArenaTab(this.world, tab));
  }

  /** Opens the page of the tab in front. Called by whatever shows it. */
  start(): void {
    this.hasStarted = true;
    this.front().start();
  }

  find(id: SwanTabId): ArenaTab { return this.list().find(tab => tab.id === id) ?? this.front(); }

  // ── Making and moving ──

  /** `keepsList` is for a tab that only comes to the front because the one before it was closed: nobody asked to see it, so the
   *  list of what is running stays up. */
  toFront(id: SwanTabId, keepsList = false): void {
    const tab = this.list().find(one => one.id === id);
    if (!tab) return;
    if (!keepsList) this.showsList.set(false);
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

  /** Another tab at the end, at the same challenge as the one in front. `by` is the assistant that opens it; left out when it is you. */
  add(by?: string): void {
    const now = this.front();
    const tab = this.insert({ id: crypto.randomUUID(), slug: now.slug() || undefined, scenario: now.scenarioId() || undefined, model: now.modelName() || undefined, openedBy: by }, now.pane(), this.list().length);
    this.hasStarted = true;
    this.toFront(tab.id);
  }

  /** A challenge that was picked elsewhere, at one of its scenarios when one is given. A tab that is there already comes to the front,
   *  and otherwise it gets one of its own, so no text of yours is left behind on a page. null is the Arena's front page, always in a
   *  new tab. */
  async open(slug: ChallengeSlug | null, scenario?: ScenarioId, by?: string): Promise<Answer<{ tab: SwanTabId }>> {
    this.hasStarted = true;
    // The one in front goes before others at the same place.
    const there = slug === null ? undefined : [this.front(), ...this.list()].find(tab => tab.slug() === slug && (scenario === undefined || tab.scenarioId() === scenario));
    if (there) {
      this.toFront(there.id);
      const answer = await this.comeBack(there);
      return isProblem(answer) ? answer : { tab: there.id };
    }
    const tab = this.insert({ id: crypto.randomUUID(), slug: slug ?? undefined, scenario, openedBy: by }, 'brief', this.list().length);
    this.showsList.set(false);
    this.frontId.set(tab.id);
    const answer = await tab.goTo(slug);
    return isProblem(answer) ? answer : { tab: tab.id };
  }

  /** A tab stays with its challenge while its page is at the Arena's list. Coming back brings the page to the challenge again, and
   *  from there to the tab's scenario and model. */
  private comeBack(tab: ArenaTab): Promise<Answer<Done>> {
    const page = tab.page(), slug = tab.slug();
    if (!page || !slug || page.slug === slug) return Promise.resolve(DONE);
    tab.arrival ??= { model: tab.modelName(), models: tab.batch(), scenario: '', texts: [], needsForm: false };
    return tab.goTo(slug);
  }

  private insert(kept: KeptTab, pane: ArenaPane, at: number): ArenaTab {
    const tab = new ArenaTab(this.world, kept);
    tab.pane.set(pane);
    const { openedBy } = kept;
    if (openedBy) this.openers.update(all => new Map(all).set(tab.id, openedBy));
    this.list.update(all => [...all.slice(0, at), tab, ...all.slice(at)]);
    return tab;
  }

  // ── Assistants ──

  /** The assistant that opened a tab, or null for one of your own. */
  openedBy(tab: SwanTabId): string | null { return this.openers().get(tab) ?? null; }
  /** Who is at work in a tab right now, or null for nobody. */
  worker(tab: SwanTabId): string | null { return this.working().get(tab) ?? null; }
  /** Told by the assistants' side when a call begins to work in a tab, and with null when it is done there. */
  setWorker(tab: SwanTabId, by: string | null): void {
    if ((this.working().get(tab) ?? null) === by) return;
    this.working.update(all => { const now = new Map(all); if (by) now.set(tab, by); else now.delete(tab); return now; });
  }

  // ── Copies ──

  /** The same try in more tabs, right after this one: scenario, models, site and the text of every box. What goes wrong in one is
   *  said in that tab. Only texts are copied: nothing is sent. `by` is the assistant that makes them; left out when it is you. */
  async copy(source: ArenaTab, times: number, by?: string): Promise<void> {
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
    const copies = Array.from({ length: Math.max(times, 1) }, (_, index) => {
      const { name: _name, id: _id, code: _code, ...same } = source.kept();
      const name = source.name() ? unusedName(source.name(), this.list().map(tab => tab.name())) : undefined;
      const tab = this.insert({ ...same, id: crypto.randomUUID(), name, scenario: scenario || undefined, openedBy: by }, source.pane(), start + index + 1);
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
    // The tab's own reasons first. A run that is over and was not handed in is told by the look at its page.
    const reason = await tab.unsent() ?? (isUnjudged(tab.glance()) ? NOT_SUBMITTED : null);
    if (reason && await this.dialogs.ask({
      title: `Close ${tab.title()}?`, text: `${reason} Closing the tab lets go of it.`,
      buttons: [{ id: 'close', label: 'Close Tab', danger: true }, { id: 'keep', label: 'Keep It' }],
    }) !== 'close') return;
    await this.drop(tab);
  }

  /** Closes it whatever it holds. The last one stays. False when the tab is still there, as when its page could not be closed. */
  private async drop(tab: ArenaTab): Promise<boolean> {
    if (!this.list().includes(tab) || this.leaving.has(tab) || this.list().length - this.leaving.size < 2) return false;
    this.leaving.add(tab);
    try {
      const answer = await tab.end();
      if (isProblem(answer)) { tab.problem.set(answer.problem); return false; }
    } finally { this.leaving.delete(tab); }
    const at = this.list().indexOf(tab), wasFront = this.front() === tab;
    this.list.update(all => all.filter(one => one !== tab));
    for (const names of [this.openers, this.working]) if (names().has(tab.id)) names.update(all => new Map([...all].filter(([id]) => id !== tab.id)));
    // Nobody asked to see the tab that comes forward now, so the list of what is running stays up.
    if (wasFront) this.toFront(this.list()[Math.min(at, this.list().length - 1)].id, true);
    return true;
  }

  // ── The list of what is running ──

  /** Called as you come to the Arena screen: with a crowd of tabs you see all of them first, not the one that happened to be in front. */
  arrive(): void { if (this.list().length > CROWD) this.showsList.set(true); }

  /** The Arena asked to slow down; only a button asks it again. Steps share it with the attempts. */
  isSlowed(): boolean { return this.shared.isSlowed; }
  setSlowed(slowed: boolean): void { this.shared.isSlowed = slowed; }

  /** Whether the list can be seen right now. It lies over the Arena screen only. */
  listIsUp(): boolean { return this.showsList() && this.injector.get(SWAN_DESK).screen() === 'arena'; }

  /** Brings the list up, also from beside Chat. */
  showList(): void {
    this.injector.get(SWAN_DESK).show('arena');
    this.showsList.set(true);
  }

  /** "Show What Is Running" and "Back to the Page" in one: from another screen it always brings the list up, because coming to the
   *  Arena screen with many tabs would do that anyway. */
  toggleList(): void {
    const isUp = this.listIsUp();
    this.injector.get(SWAN_DESK).show('arena');
    this.showsList.set(!isUp);
  }

  /** Whether a tab's run is with the judge or has its verdict, by the tab's own mark and the last look at its page. What was handed
   *  in before the last start is not remembered here. */
  isSubmitted(tab: ArenaTab): boolean { return SUBMITTED.has(tab.state()) && !isUnjudged(tab.glance()); }

  /** The Close finished buttons of the list of what is running. Closes those of `tabs` whose run was submitted and that hold nothing
   *  unsent, without a question and without a wait, because you pressed for it. A verdict that is still to come does not keep a tab,
   *  since verdicts are read for the try and not for the tab. A tab an assistant is at work in stays. The tab in front and the last
   *  tab at a challenge stay too. Gives how many were closed. */
  async closeFinished(tabs: readonly ArenaTab[]): Promise<number> {
    let closed = 0;
    for (const tab of tabs) if (!tab.isClosed() && this.isSubmitted(tab) && await this.closeIfDone(tab)) closed += 1;
    return closed;
  }

  /** The one rule for letting go of a finished tab. True when it closed. */
  private async closeIfDone(tab: ArenaTab): Promise<boolean> {
    if (!this.isDone(tab)) return false;
    const { turn } = tab.jobs;
    // Looking at the page takes a moment, in which someone may have begun to use the tab. Text that was not sent, a run that is going
    // and a run that was not handed in all keep it open.
    if (await tab.unsent() !== null || tab.jobs.turn !== turn || !this.isSubmitted(tab) || !this.isDone(tab)) return false;
    return this.drop(tab);
  }

  /** What can be told without looking at the page. */
  private isDone(tab: ArenaTab): boolean {
    if (this.list().length < 2 || tab.isClosed() || tab === this.front() || tab.busy() || this.working().has(tab.id)) return false;
    // A chat that goes on is never over by itself. With Close finished you say that it is over, and then it only has to be handed in
    // as it is now.
    if (chatGoesOn(tab.glance()) && !chatOf(tab)?.submitted) return false;
    // Attempts and results find their challenge by a tab that is at it. The last one there stays, or they would find nothing.
    return this.list().some(other => other !== tab && !this.leaving.has(other) && other.slug() === tab.slug());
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

/** The kept tabs that can be read as tabs. */
function usable(tabs: unknown): KeptTab[] { return Array.isArray(tabs) ? tabs.filter((tab): tab is KeptTab => typeof tab?.id === 'string') : []; }

/** The chat on a tab's page, as far as its last look tells of one. */
function chatOf(tab: ArenaTab): ChatFacts | null { const look: ChatLook | null = tab.glance(); return look?.chat ?? null; }

/** Every box with what it holds, drafts first, by its name. A menu that is not set is left out. */
function textsOf(tab: ArenaTab): Arrival['texts'] {
  const form = tab.form(), scenario = tab.formScenario();
  if (!form || !scenario) return [];
  return fieldNames(form, scenario).flatMap(({ box, name }, index) => {
    const text = tab.texts.textOf(form.fields[index]);
    return form.fields[index].kind === 'choice' && !text ? [] : [{ name, text }];
  });
}
