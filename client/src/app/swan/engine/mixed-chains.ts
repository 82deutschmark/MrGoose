/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Runs many chains at once in which the engine's steps and the app's own steps stand side by side. Goes in rounds: every
 *          chain's next stretch of engine steps in one message, then the own steps that come next, those of one script in one
 *          request. So a hundred chains cost no more trips than the longest of them.
 * SRP/DRY check: Pass - the order of the work only. The engine, the backend and the codes are handed in.
 */
import type { Answer, ChainRun, ChainStep, EngineJob, RespellResult } from '../contracts';
import { type CodeSteps, RESPELLING_SCRIPTS, isOwnStep, scriptOf } from './own-names';
import { CANCELLED } from './worker-link';

export interface ChainParts {
  /** One run for each job, in the same order. No own steps in them. */
  engine(jobs: EngineJob[]): Promise<Answer<ChainRun[]>>;
  respell(texts: string[], scripts: string[]): Promise<Answer<RespellResult[]>>;
  codes: CodeSteps | null;
}

/** One chain on its way. */
class Course {
  at = 0;
  message = '';
  constructor(readonly steps: ChainStep[], public text: string) {}

  get isGoing(): boolean { return !this.message && this.at < this.steps.length; }
  get next(): ChainStep { return this.steps[this.at]; }
  /** The engine's steps from here to the next own one. */
  get stretch(): ChainStep[] {
    const own = this.steps.findIndex((step, index) => index >= this.at && isOwnStep(step.id));
    return this.steps.slice(this.at, own < 0 ? undefined : own);
  }

  took(run: ChainRun, length: number): void {
    this.text = run.output;
    if (!run.error) { this.at += length; return; }
    // The engine saw only this stretch, so it counts from its first step.
    const number = this.at + run.error.stepIndex + 1;
    this.message = run.error.message.replace(/\bstep \d+/, `step ${number}`);
    this.at = number - 1;
  }

  tookOwn(answer: Answer<{ text: string }>): void {
    if ('problem' in answer) { this.message = `step ${this.at + 1}: ${answer.problem}`; return; }
    this.text = answer.text;
    this.at++;
  }

  get run(): ChainRun { return { output: this.text, error: this.message ? { stepIndex: this.at, message: this.message } : null }; }
}

export async function runMixed(jobs: EngineJob[], parts: ChainParts, signal?: AbortSignal): Promise<Answer<ChainRun[]>> {
  const courses = jobs.map(job => new Course(job.steps, job.text));
  for (let going = courses.filter(one => one.isGoing); going.length; going = going.filter(one => one.isGoing)) {
    if (signal?.aborted) return CANCELLED;
    const inEngine = going.filter(one => !isOwnStep(one.next.id)), own = going.filter(one => isOwnStep(one.next.id));
    if (inEngine.length) {
      const stretches = inEngine.map(one => one.stretch);
      const runs = await parts.engine(inEngine.map((one, index) => ({ steps: stretches[index], text: one.text })));
      if ('problem' in runs) return runs;
      inEngine.forEach((one, index) => one.took(runs[index], stretches[index].length));
    }
    const byScript = new Map<string | null, Course[]>();
    for (const one of own) {
      const script = scriptOf(one.next.id);
      byScript.set(script, [...byScript.get(script) ?? [], one]);
    }
    for (const [script, some] of byScript) {
      if (script === null) {
        for (const one of some) one.tookOwn(codeStep(one, parts.codes));
      } else if (!RESPELLING_SCRIPTS.includes(script)) {
        for (const one of some) one.tookOwn({ problem: 'this script is not in the app' });
      } else {
        const results = await parts.respell(some.map(one => one.text), [script]);
        if ('problem' in results) return results;
        const [{ problem, texts }] = results;
        some.forEach((one, index) => one.tookOwn(problem ? { problem } : { text: texts[index] }));
      }
    }
  }
  return courses.map(one => one.run);
}

function codeStep({ next, text }: Course, codes: CodeSteps | null): Answer<{ text: string }> {
  return codes?.ids.includes(next.id) ? codes.run(next.id, text, next.param) : { problem: 'this code is not in the app' };
}
