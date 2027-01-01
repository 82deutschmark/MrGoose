/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Which markers, such as {{org.name}}, stand in the texts of each submission, noted down in the workbench so that a long
 *          list can be narrowed down by one. A submission always has the same texts, so each is read once.
 *          Ported from the "for every submission" part of MarkerUse.swift.
 * SRP/DRY check: Pass - finding and noting only. Which texts of an attempt are yours is workbench-sent.ts, reading an attempt of
 *          each submission workbench-sort.ts, keeping the result workbench-filing.ts. Which markers a scenario has, and which of
 *          those written are wrong for it, belongs to the markers and is not here.
 */
import type { RunDetail, WorkbenchBooks } from '../contracts';
import { submissionsWithoutMarkers } from './workbench-documents';
import { writeBatch } from './workbench-filing';
import { allMarkersIn as bracedIn } from './marker-use';
import { allOfSent, sentOf } from './workbench-sent';
import { type TextsReader, detailsOfSubmissions } from './workbench-sort';

/** How many submissions are read and written at once. */
const PART = 100;
/** A marker has a name of letters, digits, "_", "." and "-", and nothing else between its braces. */
const IS_MARKER = /^\{\{[\p{L}\p{M}\p{N}\p{Pc}.\-]+\}\}$/u;

/** Everything in double braces, from left to right, whether it is a marker or not: marker-use.ts has the one copy. */
export { bracedIn };

/** Which markers stand in one attempt's texts, each once, whether its scenario has them or not. What was typed in the form's other
 *  boxes counts too: an address of yours can hold a marker. */
export function markersWritten(detail: RunDetail): string[] {
  const sent = sentOf(detail);
  return sent ? [...new Set(allOfSent(sent).flatMap(one => bracedIn(one.text)).filter(one => IS_MARKER.test(one)))] : [];
}

/** `read`: how many submissions were looked through. `stopped`: the signal ended it early. `warning`: a part could not be written. */
export interface MarkersNoted { books: WorkbenchBooks; read: number; stopped: boolean; warning?: string; }

/**
 * Reads the texts of every submission whose markers were not noted yet. One whose texts are nowhere to be found is looked for again
 * the next time. Best after sorting. Can be stopped; what was read stays. `progress` gets how many are done, and of how many.
 */
export async function noteMarkers(books: WorkbenchBooks, texts: TextsReader,
  more: { progress?: (done: number, of: number) => void; signal?: AbortSignal; written?: (books: WorkbenchBooks) => void } = {}): Promise<MarkersNoted> {
  const fresh = submissionsWithoutMarkers(books.workbench);
  let now = books, read = 0;
  for (let start = 0; start < fresh.length; start += PART) {
    if (more.signal?.aborted) return { books: now, read, stopped: true };
    const details = await detailsOfSubmissions(fresh.slice(start, start + PART), texts);
    const used = Object.fromEntries([...details].map(([id, detail]) => [id, markersWritten(detail)]));
    const answer = writeBatch(now, { used });
    if ('problem' in answer) return { books: now, read, stopped: false, warning: answer.problem };
    now = answer.books;
    read += details.size;
    more.written?.(now);
    more.progress?.(Math.min(start + PART, fresh.length), fresh.length);
  }
  return { books: now, read, stopped: false };
}
