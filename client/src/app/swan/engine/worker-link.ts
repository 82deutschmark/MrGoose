/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One worker with the text engine (public/engine/dash-worker.js), and the row of calls waiting for it. Calls are answered in
 *          the order asked. A call that is stopped answers at once: one still waiting is never sent, one that runs already is
 *          dropped when it comes back. EngineClient has two of these, so that a slow search never holds up a chain.
 * SRP/DRY check: Pass - text in, text out. What the calls mean is engine-client.ts.
 */
import type { Answer, Problem, WorkerCallName, WorkerReply, WorkerRequest } from '../contracts';

export const NOT_LOADED: Problem = { problem: 'The text engine could not be loaded.' };
export const CANCELLED: Problem = { problem: 'This was stopped.', code: 'cancelled' };

interface Call extends WorkerRequest { settle(answer: Answer<{ value: string }>): void; }

export class WorkerLink {
  private worker: Worker | null = null;
  private running: Call | null = null;
  private waiting: Call[] = [];
  private lastId = 0;

  constructor(private readonly makeWorker: () => Worker) {}

  call(name: WorkerCallName, args: string[], signal?: AbortSignal): Promise<Answer<{ value: string }>> {
    if (signal?.aborted) return Promise.resolve(CANCELLED);
    return new Promise(resolve => {
      const stop = () => {
        this.waiting = this.waiting.filter(one => one !== call);
        call.settle(CANCELLED);
      };
      const call: Call = {
        id: ++this.lastId, name, args,
        settle: answer => {
          signal?.removeEventListener('abort', stop);
          resolve(answer);
        },
      };
      signal?.addEventListener('abort', stop, { once: true });
      this.waiting.push(call);
      this.sendNext();
    });
  }

  private sendNext(): void {
    const next = this.running ? undefined : this.waiting.shift();
    if (!next) return;
    this.running = next;
    try {
      this.worker ??= this.start();
      this.worker.postMessage({ id: next.id, name: next.name, args: next.args } satisfies WorkerRequest);
    } catch { this.fail(); }
  }

  private start(): Worker {
    const worker = this.makeWorker();
    worker.onmessage = (event: MessageEvent<WorkerReply>) => this.take(event.data);
    // Errors inside a call come back as an answer, so this one is only the engine not loading.
    worker.onerror = event => {
      event.preventDefault();
      if (worker === this.worker) this.fail();
    };
    return worker;
  }

  private take(reply: WorkerReply): void {
    if (reply.id !== this.running?.id) return;
    const { settle } = this.running;
    this.running = null;
    settle('error' in reply ? { problem: reply.error } : { value: reply.value });
    this.sendNext();
  }

  /** Everyone who waits is told, and the next call starts a new worker. */
  private fail(): void {
    const all = this.running ? [this.running, ...this.waiting] : this.waiting;
    this.worker?.terminate();
    this.worker = null;
    this.running = null;
    this.waiting = [];
    for (const call of all) call.settle(NOT_LOADED);
  }
}
