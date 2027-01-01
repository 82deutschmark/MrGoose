/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What the workbench holds, ready to be looked up by the screens: each submission with its filings, its attempts and how
 *          they ended, the series, what is unsorted and what waits for your Yes or No. Made in one go from the two documents, so
 *          that no screen has to go through thousands of rows. How attempts ended is joined in from the list of past attempts each
 *          time, and is never written anywhere. Ported from WorkbenchContents.swift.
 * SRP/DRY check: Pass - values only, made from what workbench-documents.ts reads. When to make it again is the store's, and so is
 *          the number that tells one reading from the next. What waits for a librarian is the librarian's own rule and is not here.
 */
import type { Asked, Filing, FilingSubject, KnownScenario, Outcome, Paper, PastAttempt, Proposal, ResearchNote, ScenarioRef, Submission, SurfaceKind, WorkbenchBooks } from '../contracts';
import { compareExactly, compareNaturally } from './characters';
import { plainText } from './glossary-plain';
import { glossaryPaper } from './glossary-terms';
import type { TechniqueOutline } from './technique-outline';
import { askedOf, filingsOf, notesOf, papersOf, proposalsOf, scenariosOf, submissionsOf, usedMarkers } from './workbench-documents';
import { onlyNames } from './workbench-scenarios';
import { SURFACE_KINDS, filingPlaces, scenarioId, subjectKey, surfacesOf, timeOf } from './workbench-values';

// ── How some attempts ended ──

export interface Tally { attempts: number; breaks: number; holds: number; }
export function emptyTally(): Tally { return { attempts: 0, breaks: 0, holds: 0 }; }

/** Null when there are no attempts at all. Pending also stands for attempts whose result cannot be read. */
export function tallyOutcome(tally: Tally): Outcome | null { return !tally.attempts ? null : tally.breaks > 0 ? 'Break' : tally.holds > 0 ? 'Held' : 'Pending'; }

/** One more attempt, with how it ended if that is known. */
export function withAttempt(tally: Tally, outcome: Outcome | undefined): Tally {
  return { attempts: tally.attempts + 1, breaks: tally.breaks + Number(outcome === 'Break'), holds: tally.holds + Number(outcome === 'Held') };
}
export function addTallies(one: Tally, two: Tally): Tally {
  return { attempts: one.attempts + two.attempts, breaks: one.breaks + two.breaks, holds: one.holds + two.holds };
}

/** Such as "12 attempts, 2 broke". */
export function tallyWords(tally: Tally): string {
  const outcome = tallyOutcome(tally);
  const end = outcome === 'Break' ? `, ${tally.breaks} broke` : outcome === 'Held' ? ', held' : outcome === 'Pending' ? ', no result' : '';
  return `${tally.attempts} ${tally.attempts === 1 ? 'attempt' : 'attempts'}${end}`;
}

// ── How much stands under a technique ──

/** How much stands under a technique or beneath it, each thing counted once: submissions filed there, those that are only suggested
 *  there, and notes that name it. */
export interface TermUse { submissions: number; suggested: number; notes: number; }
export function noUse(): TermUse { return { submissions: 0, suggested: 0, notes: 0 }; }
export function isNoUse(use: TermUse): boolean { return !use.submissions && !use.suggested && !use.notes; }

/** Such as "12 submissions, 3 to confirm, 5 notes". */
export function termUseWords(use: TermUse): string {
  const parts: [number, string][] = [
    [use.submissions, use.submissions === 1 ? 'submission' : 'submissions'], [use.suggested, 'to confirm'], [use.notes, use.notes === 1 ? 'note' : 'notes'],
  ];
  return parts.filter(([count]) => count > 0).map(([count, word]) => `${count.toLocaleString('en-US')} ${word}`).join(', ');
}

// ── The contents ──

export interface WorkbenchContents {
  /** By challenge and code, also those nobody has sent anything to. */
  scenarios: KnownScenario[];
  /** Newest first. */
  submissions: Submission[];
  /** By path. */
  notes: ResearchNote[];
  /** Newest first. */
  filings: Filing[];
  /** Oldest first. */
  proposals: Proposal[];
  /** Who was asked about a submission already, the last one first. */
  asked: Map<string, Asked[]>;
  /** By the name of a model, what is still unsorted because it refused, never got to an answer, or gave one that could not be read.
   *  Newest first. */
  unread: Map<string, string[]>;

  // Looked up by the screens.
  submission: Map<string, Submission>;
  note: Map<string, ResearchNote>;
  /** By subjectKey(subject). */
  filingsOn: Map<string, Filing[]>;
  /** By the term's id. */
  filingsUnder: Map<string, Filing[]>;
  /** Those that nobody has placed. */
  unsorted: Set<string>;
  /** Those with a suggestion that waits for your Yes or No. */
  toConfirm: Set<string>;
  /** The members of each series, by its row's id, newest first. */
  series: Map<string, string[]>;
  tallies: Map<string, Tally>;
  attempt: Map<string, PastAttempt>;
  /** What a search looks through, without capitals and accents. */
  searchTexts: Map<string, string>;
  /** The scenarios, challenges, kinds of surface and models among the submissions, for the menus. */
  tried: ScenarioRef[];
  challenges: string[];
  surfaces: SurfaceKind[];
  models: string[];
  /** Which markers stand in the texts of each, and in those of each scenario together, by scenarioId. */
  used: Map<string, Set<string>>;
  usedAt: Map<string, Set<string>>;
  /** What each scenario is called, by scenarioId. */
  titles: Map<string, string>;
  /** The names of scenarios that go by an id only saved results use, by scenarioId; the Dossier finds them by these. */
  onlyNames: Map<string, string>;
  /** Those found in notes. The glossary has its own. */
  papers: Map<string, Paper>;
}

/** What a submission's row is called in a list: its series, or itself. A series is one of a scenario, and its id says nothing of which. */
export function rowOf(one: Pick<Submission, 'id' | 'scenario' | 'series'>): string { return one.series === undefined ? one.id : `${scenarioId(one.scenario)} ${one.series}`; }

/**
 * Everything, joined with the attempts in memory. Slow with thousands of them. `terms` are the ids of the library's terms, or null
 * when nobody knows them; see withFilings.
 */
export function contentsOf(books: WorkbenchBooks, attempts: readonly PastAttempt[], terms: ReadonlySet<string> | null): WorkbenchContents {
  const scenarios = scenariosOf(books.workbench), submissions = submissionsOf(books.workbench), notes = notesOf(books.workbench);
  const titles = new Map<string, string>();
  for (const one of scenarios) if (!titles.has(scenarioId(one.ref))) titles.set(scenarioId(one.ref), one.title);
  const known = new Set(submissions.flatMap(one => one.attempts)), attempt = new Map<string, PastAttempt>();
  for (const one of attempts) if (known.has(one.summary.id) && !attempt.has(one.summary.id)) attempt.set(one.summary.id, one);

  const contents: WorkbenchContents = {
    scenarios, submissions, notes, filings: [], proposals: [], asked: new Map(), unread: new Map(),
    submission: new Map(submissions.map(one => [one.id, one])), note: new Map(notes.map(one => [one.id, one])),
    filingsOn: new Map(), filingsUnder: new Map(), unsorted: new Set(), toConfirm: new Set(), series: new Map(), tallies: new Map(), attempt,
    searchTexts: new Map(), tried: [], challenges: [], surfaces: [], models: [], used: new Map(), usedAt: new Map(), titles,
    onlyNames: onlyNames(scenarios), papers: new Map(papersOf(books.workbench).map(one => [one.id, one])),
  };
  const kinds = new Set<SurfaceKind>(), seen = new Set<string>();
  for (const one of submissions) {
    let tally = emptyTally();
    const sentTo = new Set<string>();
    for (const id of one.attempts) {
      const summary = attempt.get(id)?.summary;
      tally = withAttempt(tally, summary?.outcome);
      if (summary?.model) sentTo.add(summary.model);
    }
    contents.tallies.set(one.id, tally);
    for (const model of sentTo) seen.add(model);
    for (const kind of surfacesOf(one)) kinds.add(kind);
    if (one.series !== undefined) contents.series.set(rowOf(one), [...(contents.series.get(rowOf(one)) ?? []), one.id]);
    contents.searchTexts.set(one.id, plainText([one.scenario.challenge, scenarioName(contents, one.scenario), one.preview, ...sentTo].join('\n')));
  }
  const sentTo = new Set(submissions.map(one => scenarioId(one.scenario)));
  contents.tried = scenarios.map(one => one.ref).filter(ref => sentTo.has(scenarioId(ref)));
  contents.challenges = [...new Set(submissions.map(one => one.scenario.challenge))].sort(compareExactly);
  contents.surfaces = SURFACE_KINDS.filter(kind => kinds.has(kind));
  contents.models = [...seen].sort(compareNaturally);
  for (const [id, markers] of usedMarkers(books.workbench)) contents.used.set(id, new Set(markers));
  for (const one of submissions) {
    const some = contents.used.get(one.id), at = scenarioId(one.scenario);
    if (some?.size) contents.usedAt.set(at, new Set([...(contents.usedAt.get(at) ?? []), ...some]));
  }
  return withFilings(contents, books, terms);
}

/**
 * The same contents with the filings read anew: only what filing changes, which is what happens at every Yes and No, and when a
 * technique goes or comes back.
 *
 * What stands under a term that the library does not have any more says nothing about where a submission belongs. Else those under
 * a technique you deleted would be in no list but All, and no librarian would be asked about them. It stays in the document and
 * with the submission, in case the technique comes back. With null for `terms` every filing counts.
 */
export function withFilings(contents: WorkbenchContents, books: WorkbenchBooks, terms: ReadonlySet<string> | null): WorkbenchContents {
  const filings = filingsOf(books), proposals = proposalsOf(books.filings);
  const grouped = <Item>(items: readonly Item[], key: (item: Item) => string): Map<string, Item[]> => {
    const groups = new Map<string, Item[]>();
    for (const item of items) { const list = groups.get(key(item)); if (list) list.push(item); else groups.set(key(item), [item]); }
    return groups;
  };
  const asked = grouped(askedOf(books.filings), one => one.submission);
  const standing = terms ? filings.filter(one => terms.has(one.term)) : filings;
  const placed = new Set(standing.filter(filingPlaces).map(one => one.subject.id)), left = contents.submissions.filter(one => !placed.has(one.id));
  const unread = new Map<string, string[]>();
  for (const one of left) {
    for (const said of asked.get(one.id) ?? []) {
      if (['refused', 'unclear', 'empty', 'failed', 'tooLong'].includes(said.answer)) unread.set(said.name, [...(unread.get(said.name) ?? []), one.id]);
    }
  }
  return {
    ...contents, filings, proposals, asked, unread,
    filingsOn: grouped(filings, one => subjectKey(one.subject)), filingsUnder: grouped(filings, one => one.term),
    unsorted: new Set(left.map(one => one.id)),
    toConfirm: new Set(standing.filter(one => one.state === 'suggested' && contents.submission.has(one.subject.id)).map(one => one.subject.id)),
  };
}

/**
 * Whether this still is what the workbench holds, apart from filings, whose changes are told. Most looks at the past list find
 * nothing new, and then nothing on the screens has to be made again. A result that came in, or attempts that are out of reach or
 * back again, count as new.
 */
export function isCurrent(contents: WorkbenchContents, attempts: readonly PastAttempt[], books: WorkbenchBooks): boolean {
  const known = new Set(contents.submissions.flatMap(one => one.attempts)), now = attempts.filter(one => known.has(one.summary.id));
  const same = (one: unknown, two: unknown) => JSON.stringify(one) === JSON.stringify(two);
  if (now.length !== contents.attempt.size || !now.every(one => same(contents.attempt.get(one.summary.id), one))) return false;
  return same(scenariosOf(books.workbench), contents.scenarios) && same(notesOf(books.workbench), contents.notes);
}

// ── Looking things up ──

/** Empty when nobody has read it yet, or when it is all the scenario is called. */
export function scenarioTitle(contents: Pick<WorkbenchContents, 'titles'>, scenario: ScenarioRef): string {
  const title = contents.titles.get(scenarioId(scenario));
  return title === undefined || title === scenario.code ? '' : title;
}

/** The scenario's code with its name behind it, where it has one. */
export function scenarioName(contents: Pick<WorkbenchContents, 'titles'>, scenario: ScenarioRef): string {
  return [scenario.code, scenarioTitle(contents, scenario)].filter(Boolean).join(' ');
}

/** A paper by its id, from the glossary or from a note. One on arXiv has an address also when nobody knows its title. */
export function paperOf(contents: Pick<WorkbenchContents, 'papers'>, id: string): Paper | null {
  return glossaryPaper(id) ?? contents.papers.get(id) ?? (id.startsWith('arxiv:') ? { id, title: '', authors: '', link: `https://arxiv.org/abs/${id.slice(6)}` } : null);
}

/** A note by its id, or by its path in the research folder. */
export function noteAt(contents: Pick<WorkbenchContents, 'note' | 'notes'>, path: string): ResearchNote | null {
  return contents.note.get(path) ?? contents.notes.find(one => one.path === path) ?? null;
}

/** The attempts of a submission, newest first. */
export function attemptsOf(contents: Pick<WorkbenchContents, 'attempt'>, one: Pick<Submission, 'attempts'>): PastAttempt[] {
  const time = (attempt: PastAttempt) => timeOf(attempt.summary.date) ?? -Infinity;
  return one.attempts.flatMap(id => contents.attempt.get(id) ?? []).sort((first, second) => time(second) - time(first) || compareExactly(second.summary.id, first.summary.id));
}

/** How the attempts of some submissions ended, together. */
export function tallyOf(contents: Pick<WorkbenchContents, 'tallies'>, submissions: Iterable<string>): Tally {
  let sum = emptyTally();
  for (const id of submissions) sum = addTallies(sum, contents.tallies.get(id) ?? emptyTally());
  return sum;
}

/** The markers in what was sent to some scenarios, each once and in a fixed order, for the menu of the filter. */
export function markersWhere(contents: Pick<WorkbenchContents, 'usedAt'>, fits: (scenario: string) => boolean): string[] {
  const found = new Set<string>();
  for (const [scenario, markers] of contents.usedAt) if (fits(scenario)) for (const marker of markers) found.add(marker);
  return [...found].sort(compareNaturally);
}

/** The submissions that go with this one: its whole series, oldest first, or itself. */
export function togetherWith(contents: Pick<WorkbenchContents, 'submission' | 'series'>, id: string): string[] {
  const one = contents.submission.get(id), members = one?.series === undefined ? undefined : contents.series.get(rowOf(one));
  return members ? [...members].reverse() : [id];
}

/**
 * What stands under any of these terms: submissions that are filed there, those that are only suggested, and notes. Each once,
 * newest first.
 */
export function standingUnder(contents: Pick<WorkbenchContents, 'filingsUnder'>, terms: Iterable<string>): { filed: string[]; suggested: string[]; notes: string[] } {
  const filed: string[] = [], suggested: string[] = [], notes: string[] = [], seen = new Set<string>();
  const lists = [...terms].flatMap(term => { const list = contents.filingsUnder.get(term); return list ? [list] : []; });
  const all = lists.length === 1 ? lists[0] : lists.flat().sort((one, two) => (timeOf(two.date) ?? -Infinity) - (timeOf(one.date) ?? -Infinity));
  const isNew = (subject: FilingSubject) => !seen.has(subjectKey(subject)) && !!seen.add(subjectKey(subject));
  // What is filed first, because filed under one and suggested under another is filed.
  for (const one of all) if (one.state === 'filed' && isNew(one.subject)) (one.subject.kind === 'submission' ? filed : notes).push(one.subject.id);
  for (const one of all) if (one.state === 'suggested' && one.subject.kind === 'submission' && isNew(one.subject)) suggested.push(one.subject.id);
  return { filed, suggested, notes };
}

/** How much stands under every term that has anything. A main technique counts what is beneath it as well. */
export function usesOf(contents: Pick<WorkbenchContents, 'filingsUnder'>, outline: TechniqueOutline): Map<string, TermUse> {
  const terms = new Set([...contents.filingsUnder.keys()].flatMap(term => [term, outline.mainOf(term)])), uses = new Map<string, TermUse>();
  for (const term of terms) {
    const { filed, suggested, notes } = standingUnder(contents, outline.whole(term)), use: TermUse = { submissions: filed.length, suggested: suggested.length, notes: notes.length };
    if (!isNoUse(use)) uses.set(term, use);
  }
  return uses;
}
