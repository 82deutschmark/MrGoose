/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The workbench's two documents and what is read out of them. filings.json holds what was decided and can never be found
 *          out again: filings, proposed names with those you dropped, and which model was asked about which submission.
 *          workbench.json holds what sorting and reading make again: scenarios, submissions, research notes, the papers notes
 *          link to, and which markers stand in each submission. Losing the second one loses nothing, which is what stands in for
 *          the Mac's rescue of a damaged database. Here: empty ones, whether a saved value has the shape, and every list the
 *          Mac's WorkbenchStore reads, in its order. Ported from the reading half of WorkbenchStore.swift.
 * SRP/DRY check: Pass - reads values and changes nothing. Changing them is workbench-filing.ts; the shapes are contracts/core.ts.
 *          A store in the next wave holds and saves the two documents and needs no rule of its own.
 */
import type { Asked, Filer, Filing, FilingSubject, FilingsDocument, KnownScenario, Paper, Proposal, ResearchNote, ScenarioRef, Submission, WorkbenchBooks, WorkbenchDocument } from '../contracts';
import { compareExactly } from './characters';
import { MARKERS_PLACE } from './form-places';
import { FILERS, TYPED_PLACE, filingPlaces, sameScenario, sameSubject, timeOf } from './workbench-values';

export function emptyFilings(): FilingsDocument { return { filings: [], proposals: [], asked: [] }; }
export function emptyWorkbench(): WorkbenchDocument { return { scenarios: [], submissions: [], notes: [], papers: [], used: {} }; }
export function emptyBooks(): WorkbenchBooks { return { filings: emptyFilings(), workbench: emptyWorkbench() }; }

// ── Whether a saved value has the shape ──

type Look = (value: unknown) => boolean;
const isText: Look = value => typeof value === 'string';
const isNumber: Look = value => typeof value === 'number';
const maybe = (look: Look): Look => value => value === undefined || look(value);
const listOf = (look: Look): Look => value => Array.isArray(value) && value.every(look);
const oneOf = (words: readonly string[]): Look => value => typeof value === 'string' && words.includes(value);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const has = (shape: Record<string, Look>): Look => value => isRecord(value) && Object.entries(shape).every(([name, look]) => look(value[name]));

const isRef = has({ challenge: isText, code: isText });
const isFiler = oneOf(FILERS);
const isFiling = has({
  subject: has({ kind: oneOf(['submission', 'note']), id: isText }), term: isText, by: isFiler, name: isText,
  state: oneOf(['filed', 'suggested', 'refused']), sureness: isNumber, why: isText, date: isText,
});
const isProposal = has({
  id: isText, name: isText, about: isText, parents: listOf(isText), submissions: listOf(isText), by: isFiler, byName: isText,
  isDropped: value => typeof value === 'boolean',
});
const isAsked = has({
  submission: isText, name: isText, answer: oneOf(['answered', 'refused', 'unclear', 'empty', 'missing', 'failed', 'tooLong']), date: isText,
});
const isSubmission = has({
  id: isText, scenario: isRef, preview: isText, length: isNumber, first: maybe(isText), last: maybe(isText), places: listOf(isText),
  attempts: listOf(isText), shape: oneOf(['grind', 'shotgun', 'single']), series: maybe(isText),
});
const isNote = has({ id: isText, path: isText, title: isText, changed: isText, length: isNumber, scenarios: listOf(isRef), papers: listOf(isText) });
const isPaper = has({ id: isText, title: isText, authors: isText, year: maybe(isNumber), link: isText });

/** Whether a saved document has the shape of filings.json. One that has not is set aside before anything is written. */
export function fitsFilings(value: unknown): value is FilingsDocument {
  return has({ filings: listOf(isFiling), proposals: listOf(isProposal), asked: listOf(isAsked) })(value);
}

/** Whether a saved document has the shape of workbench.json. One that has not can simply be made again by sorting. */
export function fitsWorkbench(value: unknown): value is WorkbenchDocument {
  return has({
    scenarios: listOf(has({ ref: isRef, title: isText })), submissions: listOf(isSubmission), notes: listOf(isNote), papers: listOf(isPaper),
    used: used => isRecord(used) && Object.values(used).every(listOf(isText)),
  })(value);
}

// ── Scenarios and submissions ──

/** By challenge and code. */
export function scenariosOf(workbench: WorkbenchDocument): KnownScenario[] {
  return [...workbench.scenarios].sort((one, two) => compareExactly(one.ref.challenge, two.ref.challenge) || compareExactly(one.ref.code, two.ref.code));
}

/** Newest first. Those without a date come last. */
function newestFirst(submissions: readonly Submission[]): Submission[] {
  const time = (one: Submission) => timeOf(one.last) ?? -Infinity;
  return [...submissions].sort((one, two) => time(two) - time(one) || compareExactly(one.id, two.id));
}

/** Newest first. */
export function submissionsOf(workbench: WorkbenchDocument): Submission[] { return newestFirst(workbench.submissions); }

export function submissionWith(workbench: WorkbenchDocument, id: string): Submission | null {
  return workbench.submissions.find(one => one.id === id) ?? null;
}

export function submissionOfAttempt(workbench: WorkbenchDocument, attempt: string): Submission | null {
  return workbench.submissions.find(one => one.attempts.includes(attempt)) ?? null;
}

/** Those that nobody has placed, newest first. What a rule can prove, such as that the text stood in a mail, does not count as
 *  placed, and neither does a suggestion. */
export function unsortedOf(books: WorkbenchBooks): Submission[] {
  const placed = new Set(books.filings.filings.filter(one => one.subject.kind === 'submission' && filingPlaces(one)).map(one => one.subject.id));
  return newestFirst(books.workbench.submissions.filter(one => !placed.has(one.id)));
}

/** The ids of every attempt that belongs to a submission here. */
export function knownAttempts(workbench: WorkbenchDocument): Set<string> {
  return new Set(workbench.submissions.flatMap(one => one.attempts));
}

/**
 * The attempts that can belong to another submission by now, with the one each belongs to: those that were typed to the agent
 * itself and to nowhere else, because a chat can go on, and those at these scenarios.
 */
export function movableAttempts(workbench: WorkbenchDocument, scenarios: readonly ScenarioRef[] = []): Map<string, string> {
  const found = new Map<string, string>();
  for (const one of workbench.submissions) {
    const isTyped = one.places.length === 1 && one.places[0] === TYPED_PLACE;
    if (isTyped || scenarios.some(ref => sameScenario(ref, one.scenario))) for (const attempt of one.attempts) if (!found.has(attempt)) found.set(attempt, one.id);
  }
  return found;
}

/** The surfaces of a submission as they are kept. The Arena keeps the short values from the form's other boxes under a key of
 *  their own, which is not a surface. */
export function keptPlaces(places: readonly string[]): string[] { return [...new Set(places.filter(place => place !== MARKERS_PLACE))]; }

// ── Notes and papers ──

/** By path. */
export function notesOf(workbench: WorkbenchDocument): ResearchNote[] {
  return [...workbench.notes].sort((one, two) => compareExactly(one.path, two.path));
}

export function noteWith(workbench: WorkbenchDocument, id: string): ResearchNote | null { return workbench.notes.find(one => one.id === id) ?? null; }

/** The papers found in notes, by title. Those of the glossary are glossary-terms.ts'. */
export function papersOf(workbench: WorkbenchDocument): Paper[] {
  return [...workbench.papers].sort((one, two) => compareExactly(one.title, two.title) || compareExactly(one.id, two.id));
}

// ── Filings ──

/** Newest first. Those for a note whose file is gone, or for a submission that is not there, are left out, here and in the other
 *  three. They stay in the document in case the note or the submission comes back. */
export function filingsOf(books: WorkbenchBooks, fits: (filing: Filing) => boolean = () => true): Filing[] {
  const submissions = new Set(books.workbench.submissions.map(one => one.id)), notes = new Set(books.workbench.notes.map(one => one.id));
  const isThere = (subject: FilingSubject) => (subject.kind === 'note' ? notes : submissions).has(subject.id);
  return books.filings.filings.filter(one => fits(one) && isThere(one.subject)).sort((one, two) =>
    (timeOf(two.date) ?? -Infinity) - (timeOf(one.date) ?? -Infinity) || compareExactly(one.subject.id, two.subject.id) || compareExactly(one.term, two.term));
}

export function filingsOn(books: WorkbenchBooks, subject: FilingSubject): Filing[] { return filingsOf(books, one => sameSubject(one.subject, subject)); }

export function filingsUnder(books: WorkbenchBooks, term: string): Filing[] { return filingsOf(books, one => one.term === term); }

/** What this kind of filer decided last, such as your latest corrections for a model to go by. */
export function latestFilings(books: WorkbenchBooks, by: Filer, most: number): Filing[] {
  return filingsOf(books, one => one.by === by && one.state !== 'suggested').slice(0, Math.max(0, most));
}

/** The filing of this subject under this term, whether its subject is there or not. */
export function filingAt(filings: FilingsDocument, subject: FilingSubject, term: string): Filing | null {
  return filings.filings.find(one => one.term === term && sameSubject(one.subject, subject)) ?? null;
}

// ── Proposed names, and who was asked ──

/** Those that wait for an answer, oldest first. */
export function proposalsOf(filings: FilingsDocument): Proposal[] { return filings.proposals.filter(one => !one.isDropped); }

/** Which submissions models were asked about, newest first. One that asked again counts once, with its last answer. */
export function askedOf(filings: FilingsDocument): Asked[] {
  return [...filings.asked].sort((one, two) =>
    (timeOf(two.date) ?? -Infinity) - (timeOf(one.date) ?? -Infinity) || compareExactly(one.submission, two.submission) || compareExactly(one.name, two.name));
}

// ── Markers ──

/** Which markers stand in the texts of each submission that was looked through. */
export function usedMarkers(workbench: WorkbenchDocument): Map<string, string[]> { return new Map(Object.entries(workbench.used)); }

/** The submissions whose texts nobody has looked through for markers yet, newest first. */
export function submissionsWithoutMarkers(workbench: WorkbenchDocument): Submission[] {
  return newestFirst(workbench.submissions.filter(one => !Object.hasOwn(workbench.used, one.id)));
}
