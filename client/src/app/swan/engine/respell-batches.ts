/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Cuts a respelling of many texts into many scripts into requests the backend takes, and puts the answers together again.
 * SRP/DRY check: Pass - sizes and order only; asking is engine-client.ts. The limits are those of RespellRequest (contracts/backend.ts).
 */
import type { RespellRequest, RespellResult } from '../contracts';

const MOST_TEXTS = 2_000;
const MOST_SCRIPTS = 58;
/** Every text counts once for each script. */
const MOST_CHARACTERS = 2_000_000;

/** In the order the answers have to be joined in: script by script, and within those text by text. */
export function respellRequests(texts: string[], scripts: string[]): RespellRequest[] {
  if (!texts.length || !scripts.length) return [];
  const longest = texts.reduce((most, text) => Math.max(most, text.length), 1);
  const together = Math.max(1, Math.min(MOST_SCRIPTS, Math.floor(MOST_CHARACTERS / longest)));
  const requests: RespellRequest[] = [];
  for (let from = 0; from < scripts.length; from += together) {
    const some = scripts.slice(from, from + together);
    let batch: string[] = [], size = 0;
    for (const text of texts) {
      const more = text.length * some.length;
      if (batch.length && (batch.length === MOST_TEXTS || size + more > MOST_CHARACTERS)) {
        requests.push({ texts: batch, scripts: some });
        batch = [];
        size = 0;
      }
      batch.push(text);
      size += more;
    }
    requests.push({ texts: batch, scripts: some });
  }
  return requests;
}

/** One result for each script, in the order of `scripts`. A script with a problem in any part has no texts at all. */
export function joinedResults(scripts: string[], parts: RespellResult[]): RespellResult[] {
  return scripts.map(script => {
    const own = parts.filter(part => part.script === script), problem = own.find(part => part.problem)?.problem;
    return problem ? { script, texts: [], problem } : { script, texts: own.flatMap(part => part.texts) };
  });
}
