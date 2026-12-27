/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Runs a chain one step at a time and keeps what each step made, so that a change near the end of a long chain runs only what
 *          comes after it, and each step's own result can be shown. Used by Transform. Ported from TransformChain.swift.
 * SRP/DRY check: Pass - remembers results; running a step is SwanEngine, what is on screen is the Transform store.
 */
import type { Answer, ChainStep, SwanEngine } from '../contracts';

/** A step with an id of its own, because the same transform can stand in a chain twice. */
export interface KeyedStep { key: string; step: ChainStep; }

export interface KeyedRun {
  /** What each step made, by its key. A failed step and those after it are missing. */
  made: Map<string, string>;
  /** The last good text. */
  output: string;
  failure: { key: string; message: string } | null;
}

interface Kept { id: string; param: string | undefined; input: string; output: string; }

export class ChainRunner {
  private kept = new Map<string, Kept>();

  constructor(private readonly engine: Pick<SwanEngine, 'run'>) {}

  /** A step runs again only when it, its setting or the text going into it changed. */
  async run(steps: KeyedStep[], input: string, signal?: AbortSignal): Promise<Answer<KeyedRun>> {
    const run: KeyedRun = { made: new Map(), output: input, failure: null };
    for (const [index, { key, step }] of steps.entries()) {
      const text = run.output, old = this.kept.get(key);
      if (old?.id === step.id && old.param === step.param && old.input === text) run.output = old.output;
      else {
        const result = await this.engine.run([step], text, signal);
        if ('problem' in result) return result;
        if (result.error) {
          // The engine saw a chain of one, so it calls every step the first.
          run.failure = { key, message: result.error.message.replace('step 1', `step ${index + 1}`) };
          break;
        }
        run.output = result.output;
        this.kept.set(key, { id: step.id, param: step.param, input: text, output: run.output });
      }
      run.made.set(key, run.output);
    }
    for (const key of this.kept.keys()) if (!steps.some(step => step.key === key)) this.kept.delete(key);
    return run;
  }
}
