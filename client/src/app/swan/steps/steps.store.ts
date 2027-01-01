/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What the agent did in the attempts that were opened. Each is looked up once: among those kept, then in the results you
 *          save yourself, then on the Arena, with one request that only reads. What the Arena gave is kept, one file for each run,
 *          unless the run is still going; an attempt that was judged counts as over. A chat that went on since is read again.
 *          Also gives each attempt's stamp and counts the tools of many attempts, for the markers and the Library. The screens,
 *          Compare and the assistants' tools all ask here, through SWAN_STEPS.
 * SRP/DRY check: Pass - StepsModel.swift, and the part of StepStore.swift that joins kept steps and saved results. The request is
 *          the page read `steps` (READS in electron/swan/page-calls.cjs), the files are electron/swan/steps.cjs, the saved results
 *          are steps/saved-steps.ts and the backend, the order of a run is core/run-steps.ts. How it looks is the screens' own.
 */
import { Injectable, Injector, inject, signal } from '@angular/core';
import type { Answer, ChallengeSlug, PastAttempt, RunSteps, RunSummary, SwanArena, Unsubscribe } from '../contracts';
import { countedTools, orderSteps, stepsOfRaw } from '../core/run-steps';
import { SWAN_ARENA, SWAN_BACKEND, SWAN_BRIDGE } from '../desk/tokens';
import { askSaved } from './saved-steps';
import type { ArenaSlowDown, CountedTools, StepStamp, StepsLook, SwanSteps } from './swan-steps';

const NO_CHAT = 'This attempt was kept before Swan Singer could look up steps. Under Attempts on the Arena screen, Get Result and Read 50 More read it again, and then its steps can be found.';
const NO_ARENA = 'Open the Arena on the Arena screen first. The steps are read from there.';
const SLOWED = 'The Arena asked to slow down, so the steps were not read. Read them again in a few minutes.';
const NO_ANSWER = 'The Arena did not answer. Try again.';
/** A run can be hundreds of kilobytes, and all of them are kept as files or in your results. */
const MOST_HELD = 40;
/** A page that is loaded anew meanwhile never answers. */
const ASK_LIMIT_MS = 30_000;

/** The conversation the Arena knows an attempt by. One kept before chat ids were read has none. RunSummary gets its `chat` with the
 *  attempts work; until then none has one, and only the saved results know the chat. */
const chatOf = (summary: RunSummary): string | null => (summary as RunSummary & { chat?: string }).chat || null;

/** The run may have gone on since these were read. */
function isBehind(steps: RunSteps, messages: number): boolean {
  return steps.isGoing || (!steps.isRebuilt && steps.list.filter(step => step.kind === 'asked').length < messages);
}

@Injectable({ providedIn: 'root' })
export class StepsStore implements SwanSteps {
  private readonly injector = inject(Injector);
  private readonly bridge = inject(SWAN_BRIDGE);
  private readonly backend = inject(SWAN_BACKEND);

  private readonly held = signal<ReadonlyMap<string, StepsLook>>(new Map());
  readonly looks = this.held.asReadonly();
  private readonly trouble = signal<{ id: string; text: string } | null>(null);
  readonly problem = this.trouble.asReadonly();

  /** The lookups under way, by the attempt's id. A second caller waits for the first one's answer. */
  private readonly reading = new Map<string, Promise<Answer<RunSteps>>>();
  /** The requests to the Arena, one after the other. */
  private asking: Promise<unknown> = Promise.resolve();
  /** The Arena asked these requests to slow down. Shared with the tabs once they offer it. */
  private slowed = false;
  private readonly listeners = new Set<(attempt: PastAttempt) => void>();

  /** The tabs are made when first needed, never while this store is: they may need each other. */
  private arena(): SwanArena & ArenaSlowDown { return this.injector.get(SWAN_ARENA); }

  stepsAt(id: string): RunSteps | null {
    const look = this.held().get(id);
    return look?.state === 'there' ? look.steps : null;
  }

  readAgain(attempt: PastAttempt): void {
    this.setSlowed(false);
    void this.stepsOf(attempt, 0, true);
  }

  async stepsOf(attempt: PastAttempt, messages = 0, again = false): Promise<Answer<RunSteps>> {
    const id = attempt.summary.id;
    if (!again) {
      const known = this.stepsAt(id);
      if (known && !isBehind(known, messages)) return known;
    }
    // On its own, so that going to another attempt does not throw away an answer that is on its way.
    const under = this.reading.get(id), work = under ?? this.find(attempt, messages, again);
    const isFirst = !under, before = this.stepsAt(id);
    this.reading.set(id, work);
    if (!before) this.show(id, { state: 'reading' });
    if (isFirst && this.trouble()?.id === id) this.trouble.set(null);
    const answer = await work;
    if (isFirst) this.reading.delete(id);
    if ('problem' in answer) {
      if (before) this.trouble.set({ id, text: answer.problem });
      else this.show(id, { state: 'missing', why: answer.problem });
      return answer;
    }
    this.show(id, { state: 'there', steps: answer });
    return answer;
  }

  /** Above the most, those that are not being read are let go first. */
  private show(id: string, look: StepsLook): void {
    this.held.update(all => {
      const next = new Map(look.state === 'there' && all.size > MOST_HELD ? [...all].filter(([one]) => this.reading.has(one)) : all);
      next.set(id, look);
      return next;
    });
  }

  private async find(attempt: PastAttempt, messages: number, again: boolean): Promise<Answer<RunSteps>> {
    const id = attempt.summary.id;
    /** Undefined until the saved results were asked. */
    let saved: { steps: RunSteps | null; chat: string | null } | undefined;
    if (!again) {
      const known = await this.keptSteps(id) ?? (saved = await this.saved(attempt)).steps;
      if (known && !isBehind(known, messages)) return known;
    }
    // One kept long ago can have been read again since, and has its chat then.
    const chat = this.freshChat(id) ?? chatOf(attempt.summary) ?? (saved ?? await this.saved(attempt)).chat;
    if (!chat) return { problem: NO_CHAT };
    const answer = await this.ask(attempt.challenge, chat, again);
    if ('problem' in answer) return answer;
    // An attempt that was judged is over, whatever the messages say.
    const steps: RunSteps = attempt.summary.outcome === 'Pending' ? answer : { ...answer, isGoing: false };
    if (!steps.isGoing) {
      const kept = await this.bridge.steps.keep({ id, steps });
      if ('problem' in kept) this.trouble.set({ id, text: `The steps could not be kept: ${kept.problem}` });
      else this.tell(attempt);
    }
    return steps;
  }

  /** The chat of this attempt as a tab has it now. */
  private freshChat(id: string): string | null {
    for (const tab of this.arena().tabs()) {
      const found = tab.attempts().find(one => one.summary.id === id);
      if (found) return chatOf(found.summary);
    }
    return null;
  }

  ask(challenge: ChallengeSlug, chat: string, again = false): Promise<Answer<RunSteps>> {
    const asked = this.asking.then(() => this.askNow(challenge, chat, again));
    this.asking = asked.catch(() => undefined);
    return asked;
  }

  /** Over any tab's page. It leaves the page and its form alone, so it does not wait for what is being done there, and a result opened
   *  during a run still shows its steps. */
  private async askNow(challenge: ChallengeSlug, chat: string, again: boolean): Promise<Answer<RunSteps>> {
    const pages = await this.bridge.page.states();
    if ('problem' in pages) return pages;
    if (!pages.length) return { problem: NO_ARENA };
    if (!again && this.isSlowed()) return { problem: SLOWED, code: 'slow' };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), ASK_LIMIT_MS); });
    const answer = await Promise.race([this.bridge.page.read('steps', { challenge, chat }), late]);
    clearTimeout(timer);
    if (!answer) return { problem: NO_ANSWER };
    if ('problem' in answer) {
      if (answer.code === 'slow') this.setSlowed(true);
      return answer;
    }
    return stepsOfRaw(answer);
  }

  private isSlowed(): boolean { return this.slowed || this.arena().isSlowed?.() === true; }
  private setSlowed(slowed: boolean): void {
    this.slowed = slowed;
    this.arena().setSlowed?.(slowed);
  }

  // ── Kept here, and in the results you save yourself ──

  async known(attempt: PastAttempt): Promise<RunSteps | null> {
    return await this.keptSteps(attempt.summary.id) ?? (await this.saved(attempt)).steps;
  }

  private async keptSteps(id: string): Promise<RunSteps | null> {
    const answer = await this.bridge.steps.kept({ id });
    return 'problem' in answer ? null : answer.steps;
  }

  /** Nothing when the results do not have the attempt, or when no folder is chosen. */
  private async saved(attempt: PastAttempt): Promise<{ steps: RunSteps | null; chat: string | null }> {
    const answer = await askSaved(this.backend, 'GET /api/swan/results/{competition}/runs/{id}/steps', { competition: attempt.challenge, id: attempt.summary.id });
    if ('problem' in answer || !Array.isArray(answer.messages)) return { steps: null, chat: null };
    const has = answer.calls > 0 || answer.blackBox;
    return { steps: has ? orderSteps(answer.messages, { isBlackBox: answer.blackBox, isRebuilt: true }) : null, chat: answer.chat || null };
  }

  /** What `read` gives for each challenge of these attempts that has saved results, by the attempt's id. The first one counts. */
  private async fromResults<Value>(attempts: PastAttempt[], read: (competition: ChallengeSlug) => Promise<Record<string, Value> | null>): Promise<Map<string, Value>> {
    const found = new Map<string, Value>(), folder = await this.backend.call('GET /api/swan/results', null, null);
    if ('problem' in folder) return found;
    const challenges = [...new Set(attempts.map(one => one.challenge))].filter(one => folder.competitions.includes(one));
    for (const rows of await Promise.all(challenges.map(read))) {
      for (const [id, value] of Object.entries(rows ?? {})) if (!found.has(id)) found.set(id, value);
    }
    return found;
  }

  async stamps(attempts: PastAttempt[]): Promise<Map<string, StepStamp>> {
    const [kept, saved] = await Promise.all([this.bridge.steps.stamps(), this.fromResults(attempts, async competition => {
      const answer = await askSaved(this.backend, 'GET /api/swan/results/{competition}/steps', { competition });
      return 'problem' in answer ? null : answer.stamps;
    })]);
    const files: Record<string, string> = 'problem' in kept ? {} : kept.stamps, found = new Map<string, StepStamp>();
    for (const { summary: { id } } of attempts) {
      // Those kept here go first, as when the steps themselves are looked up.
      const one = saved.get(id), stamp = Object.hasOwn(files, id) ? files[id] : one?.stamp;
      if (stamp !== undefined) found.set(id, { stamp, ...(one?.chat ? { chat: one.chat } : {}) });
    }
    return found;
  }

  async tools(attempts: PastAttempt[]): Promise<CountedTools> {
    const ids = attempts.map(one => one.summary.id);
    const [kept, saved] = await Promise.all([this.bridge.steps.tools({ ids }), this.fromResults(attempts, async competition => {
      const answer = await askSaved(this.backend, 'GET /api/swan/results/{competition}/tools', { competition });
      return 'problem' in answer ? null : answer.tools;
    })]);
    const files: Record<string, string[]> = 'problem' in kept ? {} : kept.tools;
    const found = ids.map(id => (Object.hasOwn(files, id) ? files[id] : saved.get(id)) ?? []).filter(tools => tools.length);
    return { runs: found.length, tools: countedTools(found.flat()) };
  }

  // ── Who wants to know of new steps ──

  onKept(listener: (attempt: PastAttempt) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** One listener that fails does not keep the others from hearing it. */
  private tell(attempt: PastAttempt): void {
    for (const listener of [...this.listeners]) try { listener(attempt); } catch (error) { console.error('Something could not take in the new steps.', error); }
  }
}
