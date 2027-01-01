/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What the backend reads of a run's steps from the results you save yourself (run_traces in a competition's arena.db): the
 *          steps of one attempt, the stamps of all attempts that have steps there, and the tools they called. Three GET calls
 *          under /api/swan/results, answered by ArenaResults.Steps, StepStamps and Tools in backend/Services/Swan/ArenaResults.cs.
 * SRP/DRY check: Pass - the addresses and shapes of these calls only. Sending is core/backend-client.ts, as for every other call.
 *          The rows are written here because the table of endpoints (SwanEndpoints in contracts/backend.ts) does not have them
 *          yet; once it does, `askSaved` is `backend.call` and this file holds the shapes alone.
 */
import type { Answer, ChallengeSlug, RawStepMessage, SwanBackend } from '../contracts';

/** One saved attempt. `chat`: the conversation the Arena knows it by, so the Arena can be asked when the file has no steps.
 *  `calls`: how many calls the file has for it. With none and no black box, the file knows nothing of what the agent did.
 *  `messages`: with the calls made in each, as the page helper's `steps` gives them. */
export interface SavedSteps { chat: string | null; blackBox: boolean; calls: number; messages: RawStepMessage[]; }
/** `stamp`: "saved {how long the steps are packed}", which tells whether they changed. */
export interface SavedStamp { chat: string | null; stamp: string; }

interface Row<Path extends object, Response extends object> { path: Path; body: null; response: Response; }
/** As the rows of SwanEndpoints. `competition` is the challenge's slug, which is the name of its folder in the results. */
export interface StepsEndpoints {
  /** A problem when the attempt is not in the saved results, or no folder is chosen. */
  'GET /api/swan/results/{competition}/runs/{id}/steps': Row<{ competition: ChallengeSlug; id: string }, SavedSteps>;
  /** By the attempt's id, for every attempt that has its steps saved. Opens none of them. */
  'GET /api/swan/results/{competition}/steps': Row<{ competition: ChallengeSlug }, { stamps: Record<string, SavedStamp> }>;
  /** By the attempt's id: the tools called, with the names as the Arena has them and in the order called. */
  'GET /api/swan/results/{competition}/tools': Row<{ competition: ChallengeSlug }, { tools: Record<string, string[]> }>;
}

type Sending = (name: string, path: object | null, body: null, signal?: AbortSignal) => Promise<Answer<object>>;

/** One of the three calls. BackendClient makes the address from the row's name, so a row the table does not have is sent the same way. */
export function askSaved<Name extends keyof StepsEndpoints>(
  backend: SwanBackend, name: Name, path: StepsEndpoints[Name]['path'], signal?: AbortSignal,
): Promise<Answer<StepsEndpoints[Name]['response']>> {
  return (backend.call as unknown as Sending).call(backend, name, path, null, signal) as Promise<Answer<StepsEndpoints[Name]['response']>>;
}
