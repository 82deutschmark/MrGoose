/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The text engine as the Swan screens use it: the DASH engine in a worker, and the names the app runs itself
 *          (scripts through the backend, small codes in the client). Implemented by engine/engine-client.ts (EngineClient).
 * SRP/DRY check: Pass - types only. Step, run and Tape shapes are the ones in tools/dash-engine.ts, not copies.
 */
import type { ChainRun, ChainStep, TapeConfig, TapePreset, TapeResult, Transform } from '../../tools/dash-engine';
import type { Answer } from './result';
import type { RespellResult } from './backend';

export type { ChainRun, ChainStep, TapeConfig, TapePreset, Transform };

/** A step of the engine's own, or "script:{Arab}" or "code:{small qr}", which the client runs itself. */
export type OwnStepPrefix = 'script:' | 'code:';

export interface EngineTag { label: string; group: string; snippet: string; }
export interface EngineCatalog { groups: string[]; transforms: Transform[]; tagGroups: string[]; tags: EngineTag[]; }
export interface EngineJob { steps: ChainStep[]; text: string; }
export interface TapeCatalog { dialects: string[]; presets: TapePreset[]; }
/** `json` is there only for a run, not for an OpenClaw transcript. */
export interface SwanTapeResult extends TapeResult { json?: string; }
export interface TranslateLanguage { code: string; label: string; alphabet: string; }
/** `endpoint` and `limit` are what the engine file says. The client never calls the endpoint and never passes it on: the backend has
 *  its own, fixed. */
export interface TranslateCatalog { endpoint: string; limit: number; languages: TranslateLanguage[]; }
/** Only `body` is translated; `lead` and `trail` go round it again unchanged. */
export interface TranslatePiece { lead: string; body: string; trail: string; }

/**
 * Every call goes to the worker, in the order asked, and answers in that order. A signal that is aborted makes the call
 * answer `cancelled`, and a result that comes later is dropped. When the worker did not start every call answers
 * "The text engine could not be loaded.", and the next call tries to start it again.
 */
export interface SwanEngine {
  catalog(): Promise<Answer<EngineCatalog>>;
  /** Runs the steps left to right, own steps too. A step that fails is in ChainRun.error, with stepIndex from 0 and the text
   *  up to there in output; a Problem means the engine or the backend did not answer at all. */
  run(steps: ChainStep[], text: string, signal?: AbortSignal): Promise<Answer<ChainRun>>;
  /** One message to the worker for all of them, one answer for each in the same order. Own steps are gathered: one respellMany for each script. */
  runMany(jobs: EngineJob[], signal?: AbortSignal): Promise<Answer<ChainRun[]>>;
  /** Ids whose name or description matches. Own names are not in it; board/board-names.ts adds those. */
  search(query: string, signal?: AbortSignal): Promise<Answer<string[]>>;
  /** Ids that would change this text, own names included. Runs in a second worker, so it never holds up `run`. */
  available(text: string, signal?: AbortSignal): Promise<Answer<string[]>>;
  /** The part after "#chain=" of a link, such as "base64,caesar:5". */
  link(steps: ChainStep[]): Promise<Answer<{ link: string }>>;
  appendTag(text: string, snippet: string): Promise<Answer<{ text: string }>>;

  tapeCatalog(): Promise<Answer<TapeCatalog>>;
  tapeBuild(config: TapeConfig, signal?: AbortSignal): Promise<Answer<SwanTapeResult>>;
  tapeNewIds(config: TapeConfig): Promise<Answer<TapeConfig>>;

  translateCatalog(): Promise<Answer<TranslateCatalog>>;
  /** For Ask Google, one request for each piece. A piece with an empty body is only space: add its `lead` and send nothing. */
  translateSplit(text: string): Promise<Answer<TranslatePiece[]>>;
  /** Reads GoogleResult.body. The engine's own sentence when it is no translation. */
  translateParse(body: string): Promise<Answer<{ text: string }>>;

  /** POST /api/swan/respell. Results in the order of `scripts`, each with its texts in the order of `texts`. More than the
   *  endpoint's limits are sent in several requests, one after the other. */
  respellMany(texts: string[], scripts: string[], signal?: AbortSignal): Promise<Answer<RespellResult[]>>;
}

// ── The worker (client/public/engine/dash-worker.js), a private matter of the engine builder ──

/** The functions of the global DashEngine that the worker passes on, and "runMany", which it adds. Arguments are the engine's own: JSON as text. */
export type WorkerCallName = 'catalog' | 'run' | 'runMany' | 'search' | 'available' | 'link' | 'appendTag'
  | 'tapeCatalog' | 'tapeBuild' | 'tapeNewIds' | 'translateCatalog' | 'translateSplit' | 'translateParse';
export interface WorkerRequest { id: number; name: WorkerCallName; args: string[]; }
/** `value` is what the engine gave: JSON as text, plain text for link and appendTag. */
export type WorkerReply = { id: number; value: string } | { id: number; error: string };
