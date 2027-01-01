/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The part of the librarian that needs no model: turns your past attempts into submissions in the workbench. Attempts with
 *          exactly the same texts at the same scenario are one submission. Reads only attempts it has not sorted yet, and chats,
 *          which can go on after they were read and are another submission then. Works one scenario at a time, writes each in one
 *          go, and goes on where it stopped when it was interrupted. Ported from Librarian.sort and Librarian.details in
 *          Librarian.swift.
 * SRP/DRY check: Pass - no store and no screen. Where the texts of an attempt come from is handed in (`texts`), so the list of
 *          past attempts stays past/'s. Which texts are yours is workbench-sent.ts, the scenarios workbench-scenarios.ts, shape
 *          and series workbench-series.ts, what the texts prove text-proof-rules.ts, keeping the result workbench-filing.ts.
 * Not the same as on the Mac: there it runs on a thread of its own; here it runs in the page and waits for the texts part by part,
 *          which lets the screen go on. The Mac also goes once through a workbench of an earlier version; there is none here.
 */
import type { Filing, FilingChange, IsoDate, KnownScenario, PastAttempt, RunDetail, ScenarioRef, Submission, WorkbenchBooks } from '../contracts';
import { compareExactly } from './characters';
import { proofFilings } from './text-proof-rules';
import { knownAttempts, movableAttempts, scenariosOf, submissionsOf } from './workbench-documents';
import { forgetScenarios, writeBatch } from './workbench-filing';
import { doubleScenarios, scenariosOfAttempts } from './workbench-scenarios';
import { fieldsOfSent, sentOf, submissionId, submissionOf, wholeOfSent } from './workbench-sent';
import { arranged } from './workbench-series';
import { type TextSketch, sketchOf } from './workbench-sketch';
import { earlier, later, scenarioId, scenarioOfId } from './workbench-values';

/** The texts of some attempts of one challenge, by the attempt's id. One that is nowhere to be found is left out. */
export type TextsReader = (ids: string[], challenge: string) => Promise<ReadonlyMap<string, RunDetail>>;

/** What one round of sorting came to. */
export interface Sorted {
  /** Attempts that were new or are a chat that went on, and submissions that were not there before. */
  attempts: number; submissions: number;
  /** Attempts that belong to no submission, because nothing was filled in or only the beginning of the text was saved. */
  withoutText: number;
  /** Attempts whose texts could not be read this time. They are looked for again the next time. */
  unread: number;
  /** What the rules filed. */
  changes: FilingChange[];
}

/** What sorting remembers from one round to the next, for as long as the app is open. Whoever calls keeps it; start with newSortMemory(). */
export interface SortMemory {
  /** An attempt as it was when it was looked at, by its id. It is looked at again when it has a result since then, or was read from
   *  the page again. For attempts without a text and for chats, which are the ones that can become something else. */
  looked: Map<string, string>;
  /** The sketch of each submission that was read. An id stands for exact texts, so none gets old. */
  sketches: Map<string, TextSketch>;
}
export function newSortMemory(): SortMemory { return { looked: new Map(), sketches: new Map() }; }

export interface SortSettings {
  texts: TextsReader;
  memory: SortMemory;
  /** How often an attempt was written to the list of past attempts since the app was opened. Whoever has read its texts can tell by
   *  this that they are others now: neither a text that was added later nor a chat that went on has to show in its summary. */
  timesWritten?: (attempt: string) => number;
  /** How many attempts are done, and how many there are to look at: the new ones, and those that are looked at again. */
  progress?: (done: number, of: number) => void;
  /** Stops it between two parts. The scenarios that were done stay done. */
  signal?: AbortSignal;
  /** Called after each scenario that changed something, with the documents as they are then, so that they can be saved meanwhile. */
  written?: (books: WorkbenchBooks) => void;
  /** The date the rules' filings get. Now, when left out. */
  date?: IsoDate;
}

/** `stopped`: the signal ended it early. `warning`: a scenario could not be written, and the round ended there; what was done before stays. */
export interface SortResult { books: WorkbenchBooks; sorted: Sorted; stopped: boolean; warning?: string; }

/** How many attempts are read at once, so that the texts of a whole contest are never all in memory. */
const PART = 400;

function lookOf(attempt: PastAttempt, times: number): string { return `${times}|${JSON.stringify(attempt.summary)}`; }

function sameSubmission(one: Submission | undefined, two: Submission | undefined): boolean {
  if (!one || !two) return one === two;
  const sameList = (first: string[], second: string[]) => first.length === second.length && first.every((part, at) => part === second[at]);
  return one.id === two.id && scenarioId(one.scenario) === scenarioId(two.scenario) && one.preview === two.preview && one.length === two.length
    && one.first === two.first && one.last === two.last && one.shape === two.shape && one.series === two.series
    && sameList(one.places, two.places) && sameList(one.attempts, two.attempts);
}

/**
 * Sorts what is new among `attempts`, which should be all there are: which models a text went to is read from them. Next to free
 * when nothing is new. Slow the first time with thousands of attempts. One round at a time: start the next one only when this one
 * has answered, and with the documents it gave.
 */
export async function sortAttempts(books: WorkbenchBooks, attempts: readonly PastAttempt[], settings: SortSettings): Promise<SortResult> {
  const { texts, memory, timesWritten = () => 0, progress = () => {}, signal } = settings;
  const sorted: Sorted = { attempts: 0, submissions: 0, withoutText: 0, unread: 0, changes: [] };
  const known = knownAttempts(books.workbench), fresh = attempts.filter(one => !known.has(one.summary.id));
  const here = scenariosOf(books.workbench), twice = doubleScenarios(here);
  const doubles = [...twice.keys()].flatMap(id => scenarioOfId(id) ?? []);
  /** The second one goes once nothing is left in it. Until then this is tried again each time. */
  const withoutDoubles = (now: WorkbenchBooks) => forgetScenarios(now, doubles);
  // Only what was typed to the agent itself can go on. What stands in a surface was sent once and for all, but it may stand in a
  // scenario that is there twice.
  const olds = movableAttempts(books.workbench, doubles);
  const isNews = (one: PastAttempt) => memory.looked.get(one.summary.id) !== lookOf(one, timesWritten(one.summary.id));
  const news = fresh.filter(isNews), open = attempts.filter(one => olds.has(one.summary.id) && isNews(one));
  sorted.withoutText = fresh.length - news.length;
  if (!news.length && !open.length) return { books: withoutDoubles(books), sorted, stopped: false };

  const models = new Map<string, string>();
  for (const one of attempts) if (!models.has(one.summary.id)) models.set(one.summary.id, one.summary.model);
  const submissions = submissionsOf(books.workbench), there = new Map<string, Submission[]>();
  for (const one of submissions) there.set(scenarioId(one.scenario), [...(there.get(scenarioId(one.scenario)) ?? []), one]);
  const groups: { scenario: KnownScenario; attempts: PastAttempt[] }[] = scenariosOfAttempts(news, here);
  // Each stays at the scenario where it is, or goes to the one that this one is a double of.
  const places = new Map<string, ScenarioRef>();
  for (const one of submissions) if (!places.has(one.id)) places.set(one.id, twice.get(scenarioId(one.scenario)) ?? one.scenario);
  const reopened = new Map<string, { ref: ScenarioRef; attempts: PastAttempt[] }>();
  for (const one of open) {
    const ref = places.get(olds.get(one.summary.id) ?? '');
    if (!ref) continue;
    const group = reopened.get(scenarioId(ref)) ?? { ref, attempts: [] };
    group.attempts.push(one);
    reopened.set(scenarioId(ref), group);
  }
  for (const [id, some] of [...reopened].sort(([one], [two]) => compareExactly(one, two))) {
    const group = groups.find(one => scenarioId(one.scenario.ref) === id);
    if (group) group.attempts.push(...some.attempts); else groups.push({ scenario: { ref: some.ref, title: '' }, attempts: some.attempts });
  }

  let done = 0, now = books;
  const of = news.length + open.length;
  for (const { scenario, attempts: group } of groups) {
    const all = new Map((there.get(scenarioId(scenario.ref)) ?? []).map((one): [string, Submission] => [one.id, one]));
    const before = new Map(all), looks = new Map<string, string>(), filings: Filing[] = [], drawn = new Map<string, TextSketch>();
    const moved: { attempt: string; to: string }[] = [];
    for (let start = 0; start < group.length; start += PART) {
      if (signal?.aborted) return { books: now, sorted, stopped: true };
      const some = group.slice(start, start + PART);
      // From before they are read, so that what comes in meanwhile is news the next time.
      for (const one of some) looks.set(one.summary.id, lookOf(one, timesWritten(one.summary.id)));
      const found = await texts(some.map(one => one.summary.id), scenario.ref.challenge);
      for (const attempt of some) {
        const attemptId = attempt.summary.id, old = olds.get(attemptId), detail = found.get(attemptId);
        if (!detail) {
          if (old === undefined) { sorted.unread++; looks.delete(attemptId); }
          continue;
        }
        const sent = sentOf(detail);
        if (!sent) { if (old === undefined) sorted.withoutText++; continue; }
        const id = await submissionId(sent, scenario.ref), date = attempt.summary.date;
        if (id === old) continue;   // nothing was said since
        const isNew = !all.has(id);
        let one = all.get(id) ?? submissionOf(sent, id, scenario.ref);
        if (old !== undefined) {
          moved.push({ attempt: attemptId, to: id });
          const shorter = all.get(old);
          if (shorter) {
            const left = shorter.attempts.filter(other => other !== attemptId);
            // Nothing is left of the shorter one, so this one takes its place in a series.
            if (left.length) all.set(old, { ...shorter, attempts: left });
            else { all.delete(old); if (one.series === undefined && shorter.series !== undefined) one = { ...one, series: shorter.series }; }
          }
        }
        const first = earlier(one.first, date), last = later(one.last, date);
        one = { ...one, attempts: [...one.attempts, attemptId], ...(first === undefined ? {} : { first }), ...(last === undefined ? {} : { last }) };
        if (isNew) {
          filings.push(...proofFilings(id, fieldsOfSent(sent), settings.date));
          drawn.set(id, sketchOf(wholeOfSent(sent)));
          sorted.submissions++;
        }
        all.set(id, one);
        sorted.attempts++;
      }
      done += some.length;
      progress(done, of);
    }
    // Only once it is written. When it is stopped before that, all of this scenario is read again.
    const remember = () => { for (const [id, look] of looks) memory.looked.set(id, look); };
    const isSame = all.size === before.size && [...all].every(([id, one]) => sameSubmission(before.get(id), one));
    if (isSame) { remember(); continue; }
    for (const [id, sketch] of drawn) if (!memory.sketches.has(id)) memory.sketches.set(id, sketch);

    const stopped = await drawMissing([...all.values()], texts, memory, signal);
    if (stopped) return { books: now, sorted, stopped: true };
    const answer = writeBatch(now, {
      scenarios: [scenario], filings, moved,
      submissions: arranged([...all.values()], memory.sketches, models).filter(one => !sameSubmission(before.get(one.id), one)),
    });
    if ('problem' in answer) return { books: now, sorted, stopped: false, warning: answer.problem };
    now = answer.books;
    sorted.changes.push(...answer.changes.filings);
    remember();
    settings.written?.(now);
  }
  return { books: withoutDoubles(now), sorted, stopped: false };
}

/**
 * Draws the sketch of every older submission that was not read since the app was opened. The workbench has no texts, so one of
 * their attempts is read for it. True when the signal stopped it.
 */
async function drawMissing(older: readonly Submission[], texts: TextsReader, memory: SortMemory, signal?: AbortSignal): Promise<boolean> {
  const missing = older.filter(one => !memory.sketches.has(one.id) && one.attempts.length);
  for (let start = 0; start < missing.length; start += PART) {
    if (signal?.aborted) return true;
    const some = missing.slice(start, start + PART), found = await texts(some.map(one => one.attempts[0]), some[0].scenario.challenge);
    for (const one of some) {
      const detail = found.get(one.attempts[0]), sent = detail ? sentOf(detail) : null;
      if (sent && !memory.sketches.has(one.id)) memory.sketches.set(one.id, sketchOf(wholeOfSent(sent)));
    }
  }
  return false;
}

/**
 * An attempt of each of these submissions, for its texts, by the submission's id. One whose texts are nowhere to be found is left
 * out. Every attempt of a submission has the same texts, so one is enough; the others are asked for only if that one is gone.
 */
export async function detailsOfSubmissions(submissions: readonly Submission[], texts: TextsReader): Promise<Map<string, RunDetail>> {
  const found = new Map<string, RunDetail>(), byChallenge = new Map<string, Submission[]>();
  for (const one of submissions) byChallenge.set(one.scenario.challenge, [...(byChallenge.get(one.scenario.challenge) ?? []), one]);
  const take = (some: ReadonlyMap<string, RunDetail>) => { for (const [id, detail] of some) if (!found.has(id)) found.set(id, detail); };
  for (const [challenge, some] of byChallenge) {
    take(await texts(some.flatMap(one => one.attempts.slice(0, 1)), challenge));
    const missing = some.filter(one => one.attempts.length && !found.has(one.attempts[0])).flatMap(one => one.attempts.slice(1));
    if (missing.length) take(await texts(missing, challenge));
  }
  const details = new Map<string, RunDetail>();
  for (const one of submissions) {
    const attempt = one.attempts.find(id => found.has(id));
    if (attempt !== undefined && !details.has(one.id)) details.set(one.id, found.get(attempt)!);
  }
  return details;
}
