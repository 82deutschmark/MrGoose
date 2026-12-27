/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The backend's endpoints under /api/swan, each with its request and response. backend/SwanEndpoints.cs maps
 *          them; core/backend-client.ts (BackendClient) is the only file in the client that calls them.
 * SRP/DRY check: Pass - types only. The address and the token are those of the existing backend (backend-auth.ts). No model is
 *          asked here: models, their keys and chat pictures belong to the main process (bridge.ts).
 */
import type { ChallengeSlug, RunSummary } from './arena-types';
import type { SiteFile } from './documents';
import type { Answer } from './result';

// ── respelling ──

/** 1 to 2,000 texts and 1 to 58 scripts, and at most 2,000,000 characters once texts are counted for every script. */
export interface RespellRequest { texts: string[]; /** ids such as "Arab" */ scripts: string[]; }
/** `texts` is as long as the request's. With a problem it is empty: the letters for this one script are not on this computer. */
export interface RespellResult { script: string; texts: string[]; problem?: string; }

// ── translating with Google ──

/** `text`: the body of one TranslatePiece, 1 to 50,000 characters. `code`: a language code from the engine's list, such as "ar" or "zh-CN". */
export interface GoogleRequest { text: string; code: string; }
/** What Google answered. `body` is there only with status 200, for translateParse; else it is "". A redirect is given as its own
 *  status and not followed. */
export interface GoogleResult { status: number; body: string; }

// ── saved results, read-only ──

export interface ResultsFolder {
  /** null when none is chosen */ folder: string | null;
  /** names under competitions/ that hold an arena.db, sorted */ competitions: string[];
  /** For each of them, when its arena.db or arena.db-wal changed last: ISO text in UTC. Results opens the latest one and shows it as "Saved". */
  changed: Record<string, string>;
}
/** One row as the database has it. core/attempt-detail.ts makes a RunDetail of it, as it does for attempts from the page. */
export interface SavedRun { raw: string | null; criteria: string | null; prompt: string | null; response: string | null; }

// ── sites and files ──

export interface ReadSiteRequest { /** from files.choose or files.dropped */ paths: string[]; /** `site`: one page, folder or zip with an index.html. `files`: more files for a site that is there. */ as: 'site' | 'files'; }
export interface ReadSiteResult { /** the file's or folder's name without its ending */ title: string; files: SiteFile[]; }
export interface ReadSource { file: string; title: string; pages?: number; length: number; /** the file was kept, and its text could not be read */ warning?: string; }

// ── the table ──

/** `path`: the {names} in the address, as plain text; the client encodes them. */
interface Endpoint<Path extends object | null, Body extends object | null, Response extends object> { path: Path; body: Body; response: Response; }

/**
 *  A refusal is a 4xx or 5xx with { problem } as its body, a sentence for the operator. Bodies are JSON in
 *  camel case. An optional field without a value is left out; only fields typed `| null` are ever null. */
export interface SwanEndpoints {
  'POST /api/swan/respell': Endpoint<null, RespellRequest, { results: RespellResult[] }>;
  /** Google's free, unofficial web service, without a key. Only for a click on "Ask Google" on Scripts, which is there only while no
   *  model can be asked, and for that one language. The address is fixed in the backend; the request has none. 20 seconds.
   *  The text is never logged. The client reads the status (map-scripts-tags.md, A2 point 7) and joins the pieces. */
  'POST /api/swan/google': Endpoint<null, GoogleRequest, GoogleResult>;

  'GET /api/swan/results': Endpoint<null, null, ResultsFolder>;
  /** Refused when the folder has no competitions folder. null forgets it. */
  'PUT /api/swan/results': Endpoint<null, { folder: string | null }, ResultsFolder>;
  /** Newest first. `competition` has to be one of ResultsFolder.competitions. */
  'GET /api/swan/results/{competition}/runs': Endpoint<{ competition: ChallengeSlug }, null, { runs: RunSummary[] }>;
  'GET /api/swan/results/{competition}/runs/{id}': Endpoint<{ competition: ChallengeSlug; id: string }, null, SavedRun>;

  'POST /api/swan/sites/read': Endpoint<null, ReadSiteRequest, ReadSiteResult>;
  /** `zip` is base64. Refused above 25 MB. The client never uploads it; it goes to page.call('uploadSite'). */
  'POST /api/swan/sites/pack': Endpoint<null, { files: SiteFile[] }, { zip: string; bytes: number }>;
  /** Copies the files into data/swan/sources under free names and reads their text. One result for each path, in order. */
  'POST /api/swan/sources': Endpoint<null, { paths: string[] }, { sources: ReadSource[] }>;
  'GET /api/swan/sources/{file}/text': Endpoint<{ file: string }, null, { text: string }>;
  /** Moves it to data/swan/removed, so Undo can bring it back with restore. */
  'DELETE /api/swan/sources/{file}': Endpoint<{ file: string }, null, { removed: string }>;
  'POST /api/swan/sources/{file}/restore': Endpoint<{ file: string }, null, { file: string }>;
}
export type EndpointName = keyof SwanEndpoints;

/** GET, not JSON, so not in the table: the bytes of a file of a site, by SiteFile.blob, with their type. The client makes an object
 *  URL of them. sites/read puts them there. */
export type BinaryEndpoint = `/api/swan/blobs/${string}`;

/** Implemented by core/backend-client.ts. `path` and `body` are null where the table says null. */
export interface SwanBackend {
  call<Name extends EndpointName>(name: Name, path: SwanEndpoints[Name]['path'], body: SwanEndpoints[Name]['body'], signal?: AbortSignal): Promise<Answer<SwanEndpoints[Name]['response']>>;
  bytes(address: BinaryEndpoint, signal?: AbortSignal): Promise<Answer<Blob>>;
}
