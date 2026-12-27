/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One thing at a time in one Arena tab. While a job runs, a second one is refused; one that must happen all the same can
 *          wait, and only one waits. When the page is loaded again the job under way is over, and what it still finds out is thrown away.
 *          What goes wrong inside a job is thrown as a Trouble and shown as a sentence.
 * SRP/DRY check: Pass - `run`, `turn` and `abandon` of ArenaModel.swift. What the jobs do is in the tab-*.ts files.
 */
import { signal } from '@angular/core';
import type { Answer, Done, Problem, ProblemCode } from '../contracts';

export const DONE: Done = { done: true };
export const pause = (milliseconds: number): Promise<void> => new Promise(resolve => { setTimeout(resolve, milliseconds); });

export const RELOADED = 'The Arena page was loaded again before this was finished. Check the form, then try again.';
const OCCUPIED = 'The app is still working on this page. Try again when it is done.';
const UNKNOWN = 'That did not work. Try it again.';

/** A whole sentence for the operator, on its way up. `isShown`: the operator sees it elsewhere already. */
export class Trouble extends Error {
  constructor(sentence: string, readonly code?: ProblemCode, readonly isShown = false) { super(sentence); }
}

export function isProblem(answer: object): answer is Problem { return 'problem' in answer; }

/** The value of an answer, or its problem thrown. */
export function must<Value extends object>(answer: Answer<Value>): Value {
  if (isProblem(answer)) throw new Trouble(answer.problem, answer.code);
  return answer as Value;
}

export function problemOf(error: unknown): Problem {
  if (error instanceof Trouble) return { problem: error.message, ...(error.code ? { code: error.code } : {}) };
  console.error('A job on an Arena tab failed.', error);
  return { problem: UNKNOWN };
}

/** What a job is given. */
export interface Job {
  /** False once the page was loaded again. */
  isOn(): boolean;
  /** Throws then. Call it after every wait, before anything is written. */
  stillOn(): void;
}

interface Waiting { start: () => void; drop: (why: Problem) => void; }

export class PageJobs {
  readonly busy = signal(false);
  readonly problem = signal<string | null>(null);
  readonly note = signal<string | null>(null);
  /** Goes up when a job starts and when the page is replaced. */
  turn = 0;
  private next: Waiting | null = null;

  /** `heard` is told of every problem. */
  constructor(private readonly heard: (problem: Problem) => void = () => undefined) {}

  get isWaiting(): boolean { return this.next !== null; }

  async run<Value extends object>(work: (job: Job) => Promise<Value>, waits = false): Promise<Answer<Value>> {
    if (!this.busy()) return this.start(work);
    if (!waits) return { problem: OCCUPIED, code: 'busy' };
    this.next?.drop({ problem: 'Something else was asked for meanwhile.', code: 'cancelled' });
    return new Promise(resolve => {
      this.next = { start: () => { void this.start(work).then(resolve); }, drop: resolve };
    });
  }

  private async start<Value extends object>(work: (job: Job) => Promise<Value>): Promise<Answer<Value>> {
    this.busy.set(true);
    this.problem.set(null);
    this.note.set(null);
    const mine = ++this.turn, isOn = () => mine === this.turn;
    let answer: Answer<Value>;
    try {
      answer = await work({ isOn, stillOn: () => { if (!isOn()) throw new Trouble(RELOADED, 'reloaded'); } });
    } catch (error) {
      answer = problemOf(error);
      this.heard(answer);
      const isQuiet = answer.code === 'cancelled' || (error instanceof Trouble && error.isShown);
      if (isOn() && !isQuiet) this.problem.set(answer.problem);
    }
    if (isOn()) {
      this.busy.set(false);
      const { next } = this;
      this.next = null;
      next?.start();
    }
    return answer;
  }

  /** The page was replaced, so nobody answers the job under way any more. */
  abandon(): void {
    this.turn += 1;
    this.busy.set(false);
    const { next } = this;
    this.next = null;
    next?.drop({ problem: RELOADED, code: 'reloaded' });
  }
}
