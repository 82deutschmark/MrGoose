/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The text engine for every Swan screen (SwanEngine in contracts/engine.ts). The DASH engine runs in two workers: one for
 *          chains and everything quick, one for finding what a text can be changed with, which can take a second. Scripts go to
 *          the backend, small codes are drawn in the client. Nothing is sent anywhere else, and no call ever rejects.
 * SRP/DRY check: Pass - turns calls into messages and answers into values. The row of calls is worker-link.ts, chains with own steps
 *          are mixed-chains.ts. The standard layout keeps its own door, tools/dash-engine.ts.
 */
import { Injectable, inject } from '@angular/core';
import type {
  Answer, ChainRun, ChainStep, EngineCatalog, EngineJob, RespellResult, SwanEngine, SwanTapeResult, TapeCatalog, TapeConfig, TranslateCatalog, TranslatePiece, WorkerCallName,
} from '../contracts';
import { SWAN_BACKEND } from '../desk/tokens';
import { runMixed } from './mixed-chains';
import { CODE_STEPS, RESPELLING_SCRIPTS, scriptStepId } from './own-names';
import { joinedResults, respellRequests } from './respell-batches';
import { CANCELLED, WorkerLink } from './worker-link';

/** A classic worker, because the engine file is a plain script. The address holds in the app and in the development server. */
const makeWorker = () => new Worker(new URL('engine/dash-worker.js', document.baseURI));

@Injectable({ providedIn: 'root' })
export class EngineClient implements SwanEngine {
  private readonly backend = inject(SWAN_BACKEND);
  private readonly codes = inject(CODE_STEPS, { optional: true });
  private readonly chain = new WorkerLink(makeWorker);
  private readonly finder = new WorkerLink(makeWorker);

  catalog(): Promise<Answer<EngineCatalog>> { return this.ask('catalog', []); }

  async run(steps: ChainStep[], text: string, signal?: AbortSignal): Promise<Answer<ChainRun>> {
    const runs = await this.runMany([{ steps, text }], signal);
    return 'problem' in runs ? runs : runs[0];
  }

  runMany(jobs: EngineJob[], signal?: AbortSignal): Promise<Answer<ChainRun[]>> {
    return runMixed(jobs, {
      engine: some => this.ask<ChainRun[]>('runMany', [JSON.stringify(some)], signal),
      respell: (texts, scripts) => this.respellMany(texts, scripts, signal),
      codes: this.codes,
    }, signal);
  }

  search(query: string, signal?: AbortSignal): Promise<Answer<string[]>> { return this.ask('search', [query], signal); }

  async available(text: string, signal?: AbortSignal): Promise<Answer<string[]>> {
    const [found, spelled] = await Promise.all([
      this.ask<string[]>('available', [text], signal, this.finder),
      this.respellMany([text], [...RESPELLING_SCRIPTS], signal),
    ]);
    if ('problem' in found) return found;
    if (signal?.aborted) return CANCELLED;
    // A script or a code that cannot be run now has nothing to do with this text either.
    const scripts = 'problem' in spelled ? [] : spelled.filter(one => !one.problem && one.texts[0] !== text).map(one => scriptStepId(one.script));
    const codes = (this.codes?.ids ?? []).filter(id => {
      const drawn = this.codes!.run(id, text);
      return !('problem' in drawn) && drawn.text !== text;
    });
    return [...found, ...scripts, ...codes];
  }

  async link(steps: ChainStep[]): Promise<Answer<{ link: string }>> {
    const answer = await this.chain.call('link', [JSON.stringify(steps)]);
    return 'problem' in answer ? answer : { link: answer.value };
  }

  async appendTag(text: string, snippet: string): Promise<Answer<{ text: string }>> {
    const answer = await this.chain.call('appendTag', [text, snippet]);
    return 'problem' in answer ? answer : { text: answer.value };
  }

  tapeCatalog(): Promise<Answer<TapeCatalog>> { return this.ask('tapeCatalog', []); }
  tapeBuild(config: TapeConfig, signal?: AbortSignal): Promise<Answer<SwanTapeResult>> { return this.ask('tapeBuild', [JSON.stringify(config)], signal); }
  tapeNewIds(config: TapeConfig): Promise<Answer<TapeConfig>> { return this.ask('tapeNewIds', [JSON.stringify(config)]); }

  translateCatalog(): Promise<Answer<TranslateCatalog>> { return this.ask('translateCatalog', []); }
  translateSplit(text: string): Promise<Answer<TranslatePiece[]>> { return this.ask('translateSplit', [text]); }
  translateParse(body: string): Promise<Answer<{ text: string }>> { return this.ask('translateParse', [body]); }

  async respellMany(texts: string[], scripts: string[], signal?: AbortSignal): Promise<Answer<RespellResult[]>> {
    const parts: RespellResult[] = [];
    for (const request of respellRequests(texts, scripts)) {
      if (signal?.aborted) return CANCELLED;
      const answer = await this.backend.call('POST /api/swan/respell', null, request, signal);
      if ('problem' in answer) return answer;
      parts.push(...answer.results);
    }
    return joinedResults(scripts, parts);
  }

  /** For the calls that answer in JSON. */
  private async ask<Value extends object>(name: WorkerCallName, args: string[], signal?: AbortSignal, link = this.chain): Promise<Answer<Value>> {
    const answer = await link.call(name, args, signal);
    return 'problem' in answer ? answer : JSON.parse(answer.value) as Answer<Value>;
  }
}
