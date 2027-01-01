/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What the store of steps offers to the screens, to Compare, to the markers work and to the assistants' tools: the steps of
 *          an attempt, looked up once and kept, with the reason when there are none. The token is SWAN_STEPS in desk/tokens.ts.
 * SRP/DRY check: Pass - types only, as the contracts are; contracts/index.ts gives them out with the others. Implemented by
 *          steps/steps.store.ts, StepsStore. The steps themselves (RunSteps) are in contracts/core.ts.
 */
import type { Signal } from '@angular/core';
import type { Answer, ChallengeSlug, PastAttempt, RunSteps, Unsubscribe } from '../contracts';

/** How the steps of one attempt stand: being looked up, there, or missing with the reason as a sentence. */
export type StepsLook = { state: 'reading' } | { state: 'there'; steps: RunSteps } | { state: 'missing'; why: string };

/** `stamp`: a short text that changes when the attempt's steps do. `chat`: the Arena's id of its conversation, when the saved results have it. */
export interface StepStamp { stamp: string; chat?: string; }

/** `runs`: how many of the attempts asked about have steps that name a tool. `tools`: by their readable names, the most used first. */
export interface CountedTools { runs: number; tools: { tool: string; count: number }[]; }

/** Implemented by steps/steps.store.ts, StepsStore. */
export interface SwanSteps {
  /** By the attempt's id. At most 40 runs are held; one that was dropped is looked up again when asked for. */
  readonly looks: Signal<ReadonlyMap<string, StepsLook>>;
  /** Why reading again, or keeping what was read, did not work, though there are steps to show. */
  readonly problem: Signal<{ id: string; text: string } | null>;
  /** The steps held for this attempt, or null. Looks nothing up. */
  stepsAt(id: string): RunSteps | null;
  /**
   * The steps of one attempt, looked up if that was not done yet: among those kept, then in the results you save yourself, then on
   * the Arena, with one request that only reads. `messages` is how many you wrote in it (messagesSent of core/run-steps.ts): a chat
   * that went on since its steps were kept is read again. `again` asks the Arena whatever is known. The problem is a sentence to show.
   */
  stepsOf(attempt: PastAttempt, messages?: number, again?: boolean): Promise<Answer<RunSteps>>;
  /** The button Read Steps Again. After the Arena asked to slow down, only this asks it again. */
  readAgain(attempt: PastAttempt): void;
  /** Asks the Arena for the steps of one conversation, and keeps nothing. One request at a time, over any tab's page, 30 seconds at most. */
  ask(challenge: ChallengeSlug, chat: string, again?: boolean): Promise<Answer<RunSteps>>;
  /** Kept here, or else in the results you save yourself; null when neither has them. Never asks the Arena. */
  known(attempt: PastAttempt): Promise<RunSteps | null>;
  /** For each of these attempts whose steps can be found without the Arena, its stamp. Opens none of the steps, so it is quick also
   *  for thousands of attempts. By the attempt's id. */
  stamps(attempts: PastAttempt[]): Promise<Map<string, StepStamp>>;
  /** Every tool called in those of the attempts whose steps are known, and how many those are. */
  tools(attempts: PastAttempt[]): Promise<CountedTools>;
  /** Told each time the steps of a finished run were read from the Arena and kept. */
  onKept(listener: (attempt: PastAttempt) => void): Unsubscribe;
}

/** What the steps ask of the Arena's tabs beyond SwanArena: the slow-down that all readings share (ArenaShared.isSlowed). Until the
 *  store behind SWAN_ARENA has these two, the steps keep a slow-down of their own. */
export interface ArenaSlowDown { isSlowed?(): boolean; setSlowed?(slowed: boolean): void; }
