/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One tab of the Arena: its page, the challenge read from it, the scenario picked here, the form, the texts that wait
 *          under Write, and the attempts. The Arena is asked once when a challenge opens and once for each press of a button; the
 *          look every few seconds only looks at the page. This class has no way to press Send: that is send-button.component.ts,
 *          which asks tab-send.ts first.
 * SRP/DRY check: Pass - state and reading of ArenaModel.swift and ArenaTab.swift. Jobs are page-jobs.ts, texts tab-drafts.ts, filling and
 *          models tab-fill.ts, bringing back tab-returns.ts, a page that was just opened tab-settle.ts, what a model may see
 *          tab-context.ts.
 */
import { computed, signal, untracked, type Injector, type Signal } from '@angular/core';
import type {
  Answer, ArenaForm, ArenaPane, AttachmentKind, ChallengeSlug, ChatAttachment, Done, FieldId, Filling, FormField, Glance, MrGooseSwanApi, Origin, PageCallInput, PageCallName, PageCallPin,
  PageCallValue, PageState, PastAttempt, PastInHand, Place, RunDetail, Scenario, ScenarioId, SwanArenaTab, SwanDialogs, SwanTabId,
} from '../contracts';
import { openWave } from '../core/challenge-now';
import { fieldId } from '../core/form-places';
import { scenarioCode, tagOf } from '../core/surfaces';
import { tryCode } from '../core/try-list';
import { SWAN_CHAT, SWAN_TRIES } from '../desk/tokens';
import type { ArenaShared, KnownChallenge } from './arena-shared';
import { DONE, PageJobs, Trouble, isProblem, must, pause, problemOf, type Job } from './page-jobs';
import { attachmentsOf } from './tab-context';
import { TabDrafts, boxName } from './tab-drafts';
import { addSurface, bringModels, bringSite, chooseSite, fillNow, putNow, setModels } from './tab-fill';
import { carryOn, putBack, useAgain, type Unfinished } from './tab-returns';
import { settleIn } from './tab-settle';
import { fitsBatch, isBatch, isUnjudged, modelNamed, pageModel, stateOf, type Arrival, type KeptTab } from './tab-state';

export const NO_CHALLENGE = 'Open a challenge on the page first.';
const SLOWED = 'The Arena asked to slow down, so nothing was read. Press Refresh in a few minutes.';
const SIGNED_OUT = 'You are not signed in. You can read, but sending and your attempts need a sign-in on the page.';
/** A question to a model does not wait longer than this for a page that hangs. */
const READ_PATIENCE = 4000;

export interface TabWorld { bridge: MrGooseSwanApi; dialogs: SwanDialogs; shared: ArenaShared; injector: Injector; }

/** What a job on a page is given: `ask` calls the page, and ends the job when the page was loaded again meanwhile. */
export interface TabJob extends Job {
  ask<Name extends PageCallName>(name: Name, input: PageCallInput<Name>, scenario?: ScenarioId): Promise<PageCallValue<Name>>;
}

export class ArenaTab implements SwanArenaTab {
  readonly id: SwanTabId;
  readonly shared: ArenaShared;
  private readonly bridge: MrGooseSwanApi;
  private readonly lastModel: string;
  private readonly lastCode: string;

  /** The name it was given, or "". */
  readonly name = signal('');
  readonly known = signal<KnownChallenge | null>(null);
  readonly slug = computed(() => this.known()?.slug ?? '');
  readonly challenge = computed(() => this.known()?.challenge() ?? null);
  readonly scenarioId = signal<ScenarioId>('');
  readonly scenario = computed(() => this.challenge()?.scenarios.find(one => one.id === this.scenarioId()) ?? null);
  readonly tag = computed(() => { const challenge = this.challenge(), scenario = this.scenario(); return challenge && scenario ? tagOf(challenge, scenario) : null; });
  readonly pane = signal<ArenaPane>('brief');

  // ── The page ──

  /** null until it was opened. */
  readonly page = signal<PageState | null>(null);
  /** Goes up when the page was opened, so that its picture begins anew. */
  readonly opened = signal(0);
  private readonly openProblem = signal<string | null>(null);
  /** Why the page is not there. Shown over it with a way to try again. */
  readonly pageProblem = computed(() => this.openProblem() ?? this.page()?.failed ?? null);
  private isOpening = false;
  private readonly closed = signal(false);
  readonly isClosed = this.closed.asReadonly();
  /** The page was opened before the sign-in, so it does not know of it. */
  isSignedOut = false;

  private readonly shownForm = signal<ArenaForm | null>(null);
  readonly form = this.shownForm.asReadonly();
  /** PageState.load when the form was read. */
  formLoad = 0;
  readonly formScenario = computed(() => this.challenge()?.scenarios.find(one => one.id === this.form()?.scenario) ?? null);
  readonly pageMatches = computed(() => !!this.scenarioId() && this.form()?.scenario === this.scenarioId());
  private readonly seenGlance = signal<Glance | null>(null);
  readonly glance = this.seenGlance.asReadonly();
  /** The model under test, and what the page shows while it shows no form. */
  readonly seen = signal<{ model: string; text: string } | null>(null);
  private isLooking = false;
  /** Attempts that had a result already when a run was first seen here, so that none of them passes for its result. */
  private readonly judged = signal<ReadonlySet<string> | null>(null);

  // ── Work ──

  readonly jobs = new PageJobs(problem => { if (problem.code === 'slow') this.shared.isSlowed = true; });
  readonly pressing = signal(false);
  readonly sending = this.pressing.asReadonly();
  readonly busy = computed(() => this.jobs.busy() || this.pressing());
  readonly problem = this.jobs.problem;
  readonly note = this.jobs.note;
  /** The page refused a click on its own Send, so the app's button is lit. */
  readonly litSend = signal(false);
  /** Send was pressed and it is not known whether it went in: the sentence that says so, with the way to Attempts. Apart from `problem`,
   *  because every job clears that, also those the tab begins by itself. It stays until the operator opens Attempts or closes it, or
   *  until another press has gone out. */
  readonly doubt = signal<string | null>(null);
  /** The page wants an answer that the picture does not give, so the way to the page itself is offered. */
  readonly offersPage = signal(false);

  // ── Under Write ──

  readonly texts: TabDrafts;
  readonly drafts: Signal<ReadonlyMap<FieldId, string>>;
  private readonly entered = signal<FieldId | null>(null);
  readonly currentBox = computed(() => (this.pageMatches() && this.form()?.fields.some(field => fieldId(field) === this.entered()) ? this.entered() : null));
  /** A box to scroll to, once. */
  readonly jump = signal<FieldId | null>(null);
  /** The past attempt that is not wholly back yet. Kept until it is, or until it is closed. */
  readonly unfinished = signal<Unfinished | null>(null);
  /** The past attempt that is being put back right now. */
  placing: Omit<Unfinished, 'reason'> | null = null;
  /** A surface whose menus were left to the operator, how many were missing then, and what was said about it. */
  half: { scenario: ScenarioId; left: number; sentence: string } | null = null;
  /** What a prompt of the Library says next in the same chat, and the message it follows. */
  readonly followUps = signal<string[]>([]);
  followUpsAfter: string | null = null;
  /** What a model's answer put last in each box, by scenario and box. */
  readonly answered = new Map<string, string>();

  // ── Models and site ──

  /** The models the form was set up for here, when there are several. The page itself only says how many. */
  readonly batch = signal<string[]>([]);
  /** Models from before, until the page is set up for them again. Tried once for each load of the page. */
  readonly wantsModels = signal<string[]>([]);
  didTryModels = false;
  /** The site the form had when there last was one. */
  readonly lastSite = signal('');
  /** The site from before, until the page has it again. Tried once for each load of the page. */
  readonly wantsSite = signal('');
  didTrySite = false;
  readonly site = computed(() => this.glance()?.site ?? '');
  /** What the page still has to be brought to, once it is there. */
  arrival: Arrival | null = null;

  // ── Attempts ──

  readonly attempts = computed(() => this.known()?.attempts() ?? []);
  readonly hasMoreAttempts = computed(() => this.known()?.hasMore() ?? true);
  /** The attempt shown under Attempts. */
  readonly attemptId = signal<string | null>(null);
  readonly newestHere = computed(() => { const name = this.scenario()?.name; return this.attempts().find(one => one.summary.title === name) ?? null; });

  private readonly world: TabWorld;

  constructor(world: TabWorld, before: KeptTab) {
    this.world = world;
    this.bridge = world.bridge;
    this.shared = world.shared;
    this.id = before.id;
    this.lastModel = before.model ?? '';
    this.lastCode = before.code ?? '';
    this.name.set(before.name ?? '');
    this.scenarioId.set(before.scenario ?? '');
    this.batch.set(before.models ?? []);
    this.lastSite.set(before.site ?? '');
    this.wantsSite.set(before.site ?? '');
    this.texts = new TabDrafts(before.id, this.slug, this.form);
    this.drafts = this.texts.onForm;
    if (!before.slug) return;
    this.known.set(this.shared.challenge(before.slug));
    this.arrival = { model: this.lastModel, models: this.batch(), scenario: '', texts: [], needsForm: false };
  }

  // ── What it is called and how it does ──

  /** The scenario on the page. Before the page was looked at, the one picked here. */
  private readonly pageScenario = computed(() => {
    const at = this.glance()?.scenario || this.scenarioId();
    return this.challenge()?.scenarios.find(one => one.id === at) ?? null;
  });
  /** Its short name, or "". */
  readonly code = computed(() => { const scenario = this.pageScenario(); return scenario ? scenarioCode(scenario) : this.lastCode; });
  /** The page's own words for the model under test. */
  readonly saidModel = computed(() => this.glance()?.model || this.seen()?.model || this.lastModel);
  /** Its own name, or "". */
  readonly modelName = computed(() => modelNamed(this.saidModel(), this.challenge()?.models.map(one => one.name) ?? []));
  readonly isBatch = computed(() => isBatch(this.modelName()));
  /** As far as is known: empty for several that were ticked on the page itself. */
  readonly models = computed(() => (this.isBatch() ? this.batch() : this.modelName() ? [this.modelName()] : []));
  /** Fetched when it is first read, because the tries need the tabs too. */
  private readonly tryCode = computed(() => { const one = untracked(() => this.world.injector.get(SWAN_TRIES, null))?.heldIn(this.id)(); return one ? tryCode(one) : ''; });
  readonly title = computed(() => this.name() || this.tryCode() || this.code() || 'New');

  readonly holdsText = computed(() => {
    // Text in a folded surface is not in the page, so then what was read before counts too.
    const typed = (this.form()?.fields ?? []).some(field => field.kind === null && !!field.value), glance = this.glance();
    return glance ? glance.filled || (glance.folded && typed) : typed;
  });
  readonly state = computed(() => stateOf({
    unjudged: isUnjudged(this.glance()), waits: !!this.arrival?.texts.length,
    running: this.glance()?.running === true, holdsText: this.holdsText(), models: this.models(), attempts: this.attempts(), judged: this.judged(),
    hasDrafts: this.texts.hasAt(this.slug(), this.form()?.scenario ?? this.scenarioId()) || this.texts.canFill(),
    showsAttempt: this.glance()?.attempt ?? this.form()?.fields.length === 0, title: this.pageScenario()?.name ?? '',
  }));

  readonly kept = computed<KeptTab>(() => ({
    id: this.id, name: this.name() || undefined, slug: this.slug() || undefined, scenario: this.scenarioId() || undefined, code: this.code() || undefined,
    model: this.modelName() || undefined, models: this.batch().length ? this.batch() : undefined, site: this.lastSite() || undefined,
  }));

  /** Why closing it would lose something, or null. */
  async unsent(): Promise<string | null> {
    await Promise.race([this.look(), pause(1000)]);
    if (this.glance()?.running || this.sending()) return 'A run is still going in this tab.';
    if (this.texts.hasAny() || this.texts.hasReplaced()) return 'This tab has text that is not on the page yet.';
    if (this.arrival?.texts.length) return 'The text copied to this tab is not on its page yet.';
    if (this.unfinished()) return 'A past attempt is only partly back in this tab.';
    if (isUnjudged(this.glance())) return 'The run in this tab is over and was not submitted to the judge. Submit does that.';
    if (this.holdsText()) return 'The boxes on this tab\'s page hold text that was not sent.';
    return this.world.injector.get(SWAN_CHAT, null)?.unasked(this.id) ? 'There is a question to the model in this tab that was not sent.' : null;
  }

  // ── Jobs ──

  run<Value extends object>(work: (job: TabJob) => Promise<Value>, waits = false): Promise<Answer<Value>> {
    // While Send is being pressed nothing else may touch the page.
    if (this.pressing()) return Promise.resolve({ problem: 'Send is under way. Try again when it is done.', code: 'busy' });
    if (!this.jobs.busy()) for (const sign of [this.litSend, this.offersPage]) sign.set(false);
    return this.jobs.run(job => work({
      ...job,
      ask: async (name, input, scenario) => {
        const value = await this.ask(name, input, scenario);
        job.stillOn();
        return value;
      },
    }), waits);
  }

  /** One call to this tab's page. Outside a job only for looks that nobody waits for. */
  async ask<Name extends PageCallName>(name: Name, input: PageCallInput<Name>, scenarioId?: ScenarioId): Promise<PageCallValue<Name>> {
    const slug = this.page()?.slug;
    if (!slug) throw new Trouble(NO_CHALLENGE);
    const pin = { slug, tabId: this.id, ...(scenarioId === undefined ? {} : { scenarioId }) } as PageCallPin<Name>;
    return must(await this.bridge.page.call(name, pin, input));
  }

  // ── Opening ──

  /** Opens the page at the challenge it had last. Does nothing when it is open or was tried already. */
  start(): void {
    if (this.page() || this.isOpening || this.openProblem() || this.closed()) return;
    void this.goTo(this.slug() || null);
  }

  /** To a challenge, or to the Arena's front page. */
  goTo(slug: ChallengeSlug | null): Promise<Answer<Done>> {
    return this.run(async job => {
      this.isOpening = true;
      this.openProblem.set(null);
      let state: PageState;
      try {
        state = await this.leaving(leave => this.bridge.page.open({ tabId: this.id, slug, ...(leave ? { leave } : {}) }));
      } catch (error) {
        const { problem, code } = problemOf(error);
        if (code !== 'cancelled') this.openProblem.set(problem);
        throw new Trouble(problem, code, true);
      } finally { this.isOpening = false; }
      if (this.closed()) { void this.bridge.page.close({ tabId: this.id }); return DONE; }
      this.took(state);
      this.opened.update(count => count + 1);
      if (state.slug && !state.loading) await this.arrive(job);
      return DONE;
    }, true);
  }

  /** Asks before text on the page is lost. */
  private async leaving(go: (leave: boolean) => Promise<Answer<PageState>>): Promise<PageState> {
    const answer = await go(false);
    if (!isProblem(answer) || answer.code !== 'unsaved') return must(answer);
    const said = await this.world.dialogs.ask({
      title: 'Leave this page?', text: `${answer.problem} What you typed on the page itself would be lost.`,
      buttons: [{ id: 'leave', label: 'Leave Anyway', danger: true }, { id: 'stay', label: 'Stay Here' }],
    });
    if (said !== 'leave') throw new Trouble('The page stayed as it was.', 'cancelled');
    return must(await go(true));
  }

  tryAgain(): void { void this.goTo(this.page()?.slug ?? (this.slug() || null)); }

  /** The page as the main process sees it now. */
  heard(now: PageState): void {
    const before = this.page();
    if (!before || this.isOpening || this.closed()) return;
    const isLoaded = now.load !== before.load, isMoved = now.slug !== before.slug, isAddressNew = now.url !== before.url;
    // What comes of a press on Send is told by its own answer, also when the page went on.
    if (isLoaded) this.abandon();
    this.took(now);
    if (now.loading || now.failed) return;
    if (isLoaded || before.loading || isMoved) {
      if (now.slug) void this.run(async job => { await this.arrive(job); return DONE; }, true);
      return;
    }
    // New Chat on the page brings boxes and changes only the address. A form that has boxes is left alone while one writes.
    if (isAddressNew && now.slug && this.form()?.fields.length === 0) void this.run(async job => { await pause(500); job.stillOn(); await this.readForm(job); await settleIn(this, job); return DONE; });
  }

  private took(now: PageState): void {
    this.page.set(now);
    if (!now.slug || this.slug() === now.slug) return;
    // What this page was still to be brought to belongs to the challenge that was left.
    this.known.set(this.shared.challenge(now.slug));
    this.shownForm.set(null);
    this.seenGlance.set(null);
    this.seen.set(null);
    this.attemptId.set(null);
    this.arrival = null;
    this.scenarioId.set('');
    for (const site of [this.wantsSite, this.lastSite]) site.set('');
    for (const names of [this.wantsModels, this.batch, this.followUps]) names.set([]);
  }

  /** No site is chosen, so the one from before is not waited for either. */
  forgetSite(): void {
    this.wantsSite.set('');
    this.lastSite.set(this.site());
  }

  private abandon(): void {
    this.jobs.abandon();
    this.isLooking = false;
    if (this.placing) this.unfinished.set({ ...this.placing, reason: 'The page was loaded again before the attempt was back under Write. Press Use Again to carry on.' });
    [this.placing, this.half] = [null, null];
    [this.didTrySite, this.didTryModels] = [false, false];
    // The new page may come up without them.
    if (!this.wantsSite()) this.wantsSite.set(this.lastSite());
    if (!this.arrival && this.batch().length > 1) this.wantsModels.set(this.batch());
  }

  /** The first moment there is something to read. After a sign-in all of it, otherwise only the form, which asks the Arena for nothing. */
  async arrive(job: TabJob): Promise<void> {
    await this.hidePanels();
    job.stillOn();
    if (this.challenge()?.signedIn !== true) return this.readChallenge(job, false);
    await this.readForm(job);
    this.settleScenario();
    this.isSignedOut = false;
    await settleIn(this, job);
    await this.firstAttempts(job);
  }

  /** Only changes what the page shows. */
  async hidePanels(): Promise<void> {
    if (this.page()?.slug) await this.ask('simplify', { on: this.shared.simple() }).catch(() => undefined);
  }

  /** The sign-in happened in another tab since this page was opened. The new page comes up empty, so what was typed on this one
   *  becomes a draft first. */
  loadAgain(): void {
    this.isSignedOut = false;
    void this.run(async job => {
      await this.readForm(job);
      for (const field of this.form()?.fields ?? []) if (field.kind === null && field.value) this.texts.rescue(field);
      const slug = this.page()?.slug;
      if (!slug) return DONE;
      this.isOpening = true;
      let state: PageState;
      // Every text was kept just now, so nothing is lost by leaving.
      try { state = must(await this.bridge.page.reload({ slug, tabId: this.id }, true)); } finally { this.isOpening = false; }
      this.took(state);
      this.opened.update(count => count + 1);
      if (!state.loading) await this.arrive(job);
      return DONE;
    }, true);
  }

  async bringForward(): Promise<void> {
    const answer = await this.bridge.page.bringForward({ tabId: this.id });
    if (isProblem(answer)) this.problem.set(answer.problem);
  }

  /** Lets go of the page and of the texts. A problem when the page could not be closed; then the tab stays. */
  async end(): Promise<Answer<Done>> {
    if (this.page()) {
      const answer = await this.bridge.page.close({ tabId: this.id });
      if (isProblem(answer) && answer.code !== 'closed') return answer;
    }
    this.closed.set(true);
    this.jobs.abandon();
    this.arrival = null;
    this.texts.end();
    return DONE;
  }

  // ── Reading ──

  setForm(form: ArenaForm): void {
    this.shownForm.set(form);
    this.formLoad = this.page()?.load ?? 0;
    const boxes = form.fields.length;
    this.seenGlance.update(glance => glance && {
      ...glance, boxes, scenario: form.scenario, attempt: !!form.scenario && !boxes, filled: form.fields.some(field => field.kind === null && !!field.value.trim()),
    });
  }
  async readForm(job: TabJob): Promise<ArenaForm> {
    const { form } = await job.ask('form', {});
    this.setForm(form);
    return form;
  }

  private async readChallenge(job: TabJob, byButton: boolean): Promise<void> {
    const known = this.known();
    if (!known || !this.page()?.slug) throw new Trouble(NO_CHALLENGE);
    if (!byButton && this.shared.isSlowed) {
      if (this.arrival) throw new Trouble(SLOWED);
      return;
    }
    await known.reading?.catch(() => undefined);
    job.stillOn();
    // Another tab may have read it while this one waited, or was told to slow down.
    if (!byButton && this.shared.isSlowed) throw new Trouble(SLOWED);
    if (byButton || known.challenge()?.signedIn !== true) {
      const read = this.ask('challenge', {}).finally(() => { known.reading = null; });
      known.reading = read;
      const challenge = await read;
      if (byButton) this.shared.isSlowed = false;
      this.shared.knows(known, challenge);
      job.stillOn();
    }
    await this.readForm(job);
    this.settleScenario();
    this.isSignedOut = this.challenge()?.signedIn === false;
    if (this.isSignedOut) this.note.set(SIGNED_OUT);
    await settleIn(this, job);
    await this.firstAttempts(job);
  }

  /** A tab without a scenario takes the one on the page, or else the first of the open wave. */
  private settleScenario(): void {
    const challenge = this.challenge();
    if (!challenge || this.scenario()) return;
    const wave = openWave(challenge), { scenarios } = challenge;
    this.scenarioId.set((this.formScenario() ?? scenarios.find(one => wave !== null && one.wave === wave) ?? scenarios[0])?.id ?? '');
  }

  /** The newest 50, once when a challenge was read. */
  private async firstAttempts(job: TabJob): Promise<void> {
    const known = this.known();
    if (!known || this.challenge()?.signedIn !== true || known.wasAsked || this.shared.isSlowed) return;
    known.wasAsked = true;
    try { await this.readNewest(job); } catch (error) {
      // A page that was replaced meanwhile never answered.
      if (!job.isOn()) known.wasAsked = false;
      throw error;
    }
  }

  private async readNewest(job: TabJob): Promise<void> {
    const known = this.known();
    if (!known?.challenge()) throw new Trouble(NO_CHALLENGE);
    const { attempts, more } = await job.ask('attempts', { page: 1 });
    this.shared.tookNewest(known, attempts, more);
  }

  refresh(): void { void this.run(async job => { await this.readChallenge(job, true); return DONE; }); }

  readAttempts(): Promise<Answer<{ attempts: PastAttempt[] }>> {
    return this.run(async job => {
      await this.readNewest(job);
      this.shared.isSlowed = false;
      return { attempts: this.attempts() };
    });
  }

  /** The next 50 older ones. For a button. */
  readOlder(): Promise<Answer<{ attempts: PastAttempt[] }>> {
    return this.run(async job => {
      const known = this.known();
      if (known?.challenge() && known.hasMore()) {
        const page = known.pages + 1, { attempts, more } = await job.ask('attempts', { page });
        this.shared.isSlowed = false;
        this.shared.tookOlder(known, page, attempts, more);
      }
      return { attempts: this.attempts() };
    });
  }

  /** Reads the newest attempts once and shows the latest at this scenario. */
  async getResult(): Promise<void> {
    this.showPane('attempts');
    const answer = await this.readAttempts(), scenario = this.scenario();
    if (isProblem(answer) || !scenario) return;
    const newest = this.newestHere(), code = scenarioCode(scenario);
    if (!newest) { this.note.set(`None of the attempts read so far is at ${code}.`); return; }
    this.attemptId.set(newest.summary.id);
    if (newest.summary.outcome === 'Pending') this.note.set(`Your newest attempt at ${code} is still pending. Press Get Result again in a while.`);
  }

  detailOf(attempt: string): RunDetail | null { return this.known()?.details.get(attempt) ?? null; }

  async readBoxes(): Promise<Answer<{ form: ArenaForm }>> {
    if (this.busy()) return { problem: 'The app is still working on this page.', code: 'busy' };
    const { turn } = this.jobs;
    const read = async (): Promise<Answer<{ form: ArenaForm }>> => {
      try {
        const { form } = await this.ask('form', {}), seen = await this.ask('look', {});
        if (turn !== this.jobs.turn) return { problem: 'The page changed while it was read.', code: 'reloaded' };
        this.setForm(form);
        this.seen.set(seen);
        return { form };
      } catch (error) { return problemOf(error); }
    };
    return Promise.race([read(), pause(READ_PATIENCE).then(() => ({ problem: 'The page did not answer in time.' }))]);
  }

  // ── Looking ──

  /** Looks at the page for its mark. Stays away while something is being done there; a page that is busy is passed over. */
  async look(): Promise<void> {
    if (!this.page()?.slug || this.pageProblem() || this.busy() || this.isLooking) return;
    this.isLooking = true;
    const { turn } = this.jobs;
    try {
      const now = await this.ask('glance', {});
      // Something was begun meanwhile, so this may be old. The next look tells.
      if (turn === this.jobs.turn && !this.pressing()) this.saw(now);
    } catch { /* the next look tells */ } finally { this.isLooking = false; }
  }

  /** Follows what is done on the page while a chat about it is open. It reads what is on the screen and asks the Arena for nothing. */
  async follow(): Promise<void> {
    if (!this.page()?.slug || this.pageProblem() || this.busy()) return;
    const { turn } = this.jobs;
    try {
      const now = await this.ask('peek', {}), seen = await this.ask('look', {});
      if (turn !== this.jobs.turn || this.busy()) return;
      if (!now.folded && JSON.stringify(now.form) !== JSON.stringify(this.form())) this.setForm(now.form);
      this.seen.set(seen);
    } catch { /* the next look tells */ }
  }

  saw(now: Glance): void {
    const before = this.glance();
    if (now.running && !before?.running) this.judged.set(new Set(this.attempts().filter(one => one.summary.outcome !== 'Pending').map(one => one.summary.id)));
    else if (!now.running && (now.boxes > 0 || now.folded || now.scenario !== before?.scenario)) this.judged.set(null);
    if (JSON.stringify(now) !== JSON.stringify(before)) this.seenGlance.set(now);
    this.sawSite(now);
    if (!this.arrival && this.wantsModels().length) {
      if (!this.didTryModels && now.boxes > 0) void this.run(async job => { await bringModels(this, job); return DONE; });
    } else if (!this.arrival && this.batch().length && now.model && !fitsBatch(now.model, this.batch().length)) this.batch.set([]);
    // An empty form can come without a new address. Copied text waits for it.
    const { arrival } = this;
    if (arrival?.needsForm && now.boxes > 0 && now.scenario === arrival.scenario && this.scenarioId() === arrival.scenario) {
      void this.run(async job => { await this.readForm(job); await settleIn(this, job); return DONE; });
    }
  }

  /** What the page says counts once it has the site from before, or a form that begins without one would wipe it. */
  private sawSite({ site, boxes }: Glance): void {
    if (site === null) return;
    if (site.toLowerCase() === this.wantsSite().toLowerCase()) this.wantsSite.set('');
    if (!this.wantsSite()) this.lastSite.set(site);
    else if (site) { this.wantsSite.set(''); this.lastSite.set(site); }   // another was chosen on the page
    else if (!this.arrival && !this.didTrySite && boxes > 0) void this.run(async job => { await bringSite(this, job); return DONE; });
  }

  // ── Scenario ──

  /** The page and this side both go to the scenario. */
  async open(scenario: Scenario, job: TabJob): Promise<void> {
    this.scenarioId.set(scenario.id);
    const { form, warning } = await job.ask('open', { wave: scenario.wave }, scenario.id);
    this.setForm(form);
    if (warning || !this.pageMatches()) this.note.set(warning ?? 'The page may be asking you something first.');
  }

  /** The scenario picked while Send was being pressed. Until that is over the tab stays with what is being sent. */
  private pickedMeanwhile: ScenarioId | null = null;

  async pick(scenario: ScenarioId): Promise<void> {
    if (this.pressing()) { this.pickedMeanwhile = scenario; return; }
    if (scenario === this.scenarioId()) return;
    this.scenarioId.set(scenario);
    // Away from this challenge the page is left alone: the brief stays readable while one browses.
    if (this.page()?.slug !== this.slug() || !this.slug() || (!this.busy() && this.pageMatches())) return;
    // Only one press can wait. A past attempt that waits keeps its turn, and brings its own scenario.
    if (this.placing && this.jobs.isWaiting) return;
    await this.run(async job => {
      // The one picked last, unless the page got there first.
      const wanted = this.scenario();
      if (wanted && !this.pageMatches()) await this.open(wanted, job);
      return DONE;
    }, true);
  }

  /** After the press. What was said about the send stays, unless going there has something to say itself. */
  async pickLate(): Promise<void> {
    const wanted = this.pickedMeanwhile, note = this.note(), problem = this.problem();
    this.pickedMeanwhile = null;
    if (wanted === null) return;
    await this.pick(wanted);
    if (this.note() === null) this.note.set(note);
    if (this.problem() === null) this.problem.set(problem);
  }

  switchPage(): void {
    this.shared.showPage();
    void this.run(async job => { const scenario = this.scenario(); if (scenario) await this.open(scenario, job); return DONE; });
  }

  // ── Write ──

  showPane(pane: ArenaPane): void {
    this.pane.set(pane);
    // There the operator sees whether it went in.
    if (pane === 'attempts') this.doubt.set(null);
  }
  readFormAgain(): void { void this.run(async job => { await this.readForm(job); return DONE; }); }
  addSurface(place: Place): void { void this.run(async job => { await addSurface(this, place, job); return DONE; }); }
  setUpModels(names: string[]): void { void this.run(async job => { await setModels(this, names, job); return DONE; }); }

  /** A site for the page's form, or none. The one who asked says what went wrong. */
  useSite(site: string | null): Promise<Answer<Done>> {
    return this.run(async job => {
      try { await chooseSite(this, site, this.scenarioId(), job); } catch (error) {
        const { problem, code } = problemOf(error);
        throw new Trouble(problem, code, true);
      }
      return DONE;
    });
  }

  /** Puts the drafts in the page's form. Nothing is sent. */
  fill(): void {
    if (!this.texts.canFill() || !this.pageMatches()) return;
    this.shared.showPage();
    void this.run(async job => { await fillNow(this, job); return DONE; });
  }
  putInPage(fillings: Filling[], addMissing: boolean): Promise<Answer<{ boxes: FieldId[]; warning?: string }>> {
    return this.run(job => putNow(this, fillings, addMissing, job));
  }

  field(box: FieldId): FormField | undefined { return this.form()?.fields.find(field => fieldId(field) === box); }
  textOf(box: FieldId): string { const field = this.field(box); return field ? this.texts.textOf(field) : ''; }
  nameOf(box: FieldId): string { const field = this.field(box); return field ? boxName(field) : ''; }
  /** For texts from elsewhere; what is typed under Write goes to `texts` itself. */
  setDraft(box: FieldId, text: string): void { const field = this.field(box); if (field) this.texts.replace(text, field); }
  enter(box: FieldId): void { this.entered.set(box); }
  jumpTo(box: FieldId): void {
    const form = this.form();
    if (!form || !this.field(box)) return;
    this.scenarioId.set(form.scenario);
    this.pane.set('write');
    this.jump.set(box);
  }
  /** What a text in a box needs so that Put Back finds that box again. */
  originOf(field: FormField): Origin | null {
    const challenge = this.challenge(), scenario = this.formScenario();
    return challenge && scenario ? { challenge: challenge.slug, scenario: scenario.id, code: scenarioCode(scenario), box: { field: fieldId(field) }, name: boxName(field), twins: [] } : null;
  }

  useAgain(past: PastInHand): Promise<void> { return useAgain(this, past); }
  carryOn(unfinished: Unfinished): Promise<void> { return carryOn(this, unfinished); }
  async putBack(texts: { text: string; origin: Origin }[]): Promise<Answer<Done>> { return putBack(this, texts); }

  attachments(kinds: AttachmentKind[]): ChatAttachment[] { return attachmentsOf(this, kinds); }

  /** The page's own words for one model, or the names of several: what Send is told. */
  modelsForSend(): string[] { return this.isBatch() ? this.batch() : [pageModel(this.saidModel())].filter(Boolean); }
}
