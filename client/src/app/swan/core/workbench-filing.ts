/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Every change to the workbench's two documents, as plain functions: each takes the documents, and gives the new ones with
 *          what it changed, or a sentence on why nothing was changed. The rules on who may change a filing are here and nowhere
 *          else, so nobody gets round them: what you decided is changed by you alone, whoever decides goes before whoever only
 *          suggests, and otherwise nobody changes what a filer who knows better said. Every change is all or nothing, and one
 *          that changes filings or proposed names returns what was there before, which is how it is taken back and done again,
 *          leaving alone what somebody changed since. Ported from the writing half of WorkbenchStore.swift.
 * SRP/DRY check: Pass - the only place that changes filings, proposed names, submissions, notes and the rest. Reading them is
 *          workbench-documents.ts, the values workbench-values.ts. Sorting attempts and reading notes make the batches; a store
 *          holds the documents, saves them and keeps the steps to take back.
 */
import type {
  Answer, Asked, Filer, Filing, FilingChange, FilingSubject, IsoDate, KnownScenario, Paper, Problem, Proposal, ProposalChange, ResearchNote,
  ScenarioRef, Submission, WorkbenchBatch, WorkbenchBooks, WorkbenchChanges,
} from '../contracts';
import { plainWords } from './glossary-plain';
import { keptPlaces } from './workbench-documents';
import { earlier, filingId, later, newFiling, rankOf, sameFiling, sameProposal, scenarioId } from './workbench-values';

/** The two sentences a person can get from here. Both are the Mac's. */
const GONE = 'This proposal is not in the list any more.';
const NAMELESS = 'A proposal needs a name.';

/** Thrown inside a change and turned into a Problem at its door, so that a change is all or nothing. */
class Refused extends Error {}

/**
 * Whether one filing may take the place of another for the same subject and term. All the rules are here: what you decided is
 * changed by you alone, and you may change anything; whoever decides goes before whoever only suggests; and otherwise nobody
 * changes what a filer who knows better said.
 */
export function mayReplace(fresh: Pick<Filing, 'by' | 'state'>, old: Pick<Filing, 'by' | 'state'>): boolean {
  if ((fresh.by === 'you') !== (old.by === 'you')) return fresh.by === 'you';
  if ((fresh.state === 'suggested') !== (old.state === 'suggested')) return old.state === 'suggested';
  return rankOf(fresh.by) >= rankOf(old.by);
}

/** A proposed name without capitals, accents and extra spaces, so that a model's small variations are one name. "" has none. */
export function plainProposalName(name: string): string { return plainWords(name); }

// ── The documents while they are being changed ──

/** Both documents opened up for one change. Nothing of what came in is altered: every entry that changes is replaced. */
class Draft {
  private readonly scenarios = new Map<string, KnownScenario>();
  private readonly submissions = new Map<string, Submission>();
  /** Which submission each attempt belongs to. An attempt belongs to one only. */
  private readonly owner = new Map<string, string>();
  private readonly notes = new Map<string, ResearchNote>();
  private readonly papers = new Map<string, Paper>();
  private readonly filings = new Map<string, Filing>();
  /** In the order they came, those you dropped among them. */
  private proposals: Proposal[];
  private readonly asked = new Map<string, Asked>();
  private readonly used: Map<string, string[]>;

  constructor(books: WorkbenchBooks) {
    const { workbench, filings } = books;
    for (const one of workbench.scenarios) if (!this.scenarios.has(scenarioId(one.ref))) this.scenarios.set(scenarioId(one.ref), one);
    for (const one of workbench.submissions) {
      if (this.submissions.has(one.id)) continue;
      this.submissions.set(one.id, one);
      for (const attempt of one.attempts) if (!this.owner.has(attempt)) this.owner.set(attempt, one.id);
    }
    for (const one of workbench.notes) if (!this.notes.has(one.id)) this.notes.set(one.id, one);
    for (const one of workbench.papers) if (!this.papers.has(one.id)) this.papers.set(one.id, one);
    this.used = new Map(Object.entries(workbench.used));
    for (const one of filings.filings) this.filings.set(filingId(one), one);
    this.proposals = [...filings.proposals];
    for (const one of filings.asked) this.asked.set(askedKey(one.submission, one.name), one);
  }

  books(): WorkbenchBooks {
    return {
      workbench: {
        scenarios: [...this.scenarios.values()], submissions: [...this.submissions.values()], notes: [...this.notes.values()],
        papers: [...this.papers.values()], used: Object.fromEntries(this.used),
      },
      filings: { filings: [...this.filings.values()], proposals: this.proposals, asked: [...this.asked.values()] },
    };
  }

  // ── what sorting and reading bring ──

  /** An empty title leaves the one there is. */
  putScenario(one: KnownScenario): void {
    const id = scenarioId(one.ref), old = this.scenarios.get(id);
    if (!old) this.scenarios.set(id, one); else if (one.title) this.scenarios.set(id, { ...old, title: one.title });
  }

  /** One that is there gets the new attempts too, a wider span of dates, and the new shape and series. An attempt that is known
   *  already stays where it is. Its scenario is added by itself. */
  putSubmission(one: Submission): void {
    this.putScenario({ ref: one.scenario, title: '' });
    const old = this.submissions.get(one.id);
    const attempts = [...(old?.attempts ?? [])];
    for (const attempt of one.attempts) {
      if (this.owner.has(attempt)) continue;
      this.owner.set(attempt, one.id);
      attempts.push(attempt);
    }
    // The earlier of the two beginnings, or the only one there is. The ends likewise.
    const first = earlier(old?.first, one.first), last = later(old?.last, one.last);
    this.submissions.set(one.id, {
      id: one.id, scenario: old?.scenario ?? one.scenario, preview: one.preview, length: one.length,
      ...(first === undefined ? {} : { first }), ...(last === undefined ? {} : { last }),
      places: keptPlaces([...(old?.places ?? []), ...one.places]), attempts, shape: one.shape, ...(one.series === undefined ? {} : { series: one.series }),
    });
  }

  /** The attempt belongs to that submission now. When the one it belonged to has none left, it was the same chat before it went on,
   *  and what somebody decided about it goes along to the new one. */
  move(attempt: string, to: string): void {
    const from = this.owner.get(attempt), target = this.submissions.get(to), old = from === undefined ? undefined : this.submissions.get(from);
    if (from === undefined || from === to || !target || !old) return;
    this.owner.set(attempt, to);
    this.submissions.set(to, { ...target, attempts: [...target.attempts, attempt] });
    const left = old.attempts.filter(one => one !== attempt);
    this.submissions.set(from, { ...old, attempts: left });
    if (left.length) return;
    // A rule looks at the longer text itself.
    for (const one of [...this.filings.values()]) {
      if (one.subject.kind === 'submission' && one.subject.id === from && one.by !== 'rule') this.file({ ...one, subject: { kind: 'submission', id: to } });
    }
    this.proposals = this.proposals.map(one => (one.submissions.includes(from)
      ? { ...one, submissions: unique(one.submissions.map(id => (id === from ? to : id))) } : one));
    // The text is longer now, so a model that was asked about the shorter one is asked again.
    for (const [key, one] of [...this.filings]) if (one.subject.kind === 'submission' && one.subject.id === from) this.filings.delete(key);
    for (const [key, one] of [...this.asked]) if (one.submission === from) this.asked.delete(key);
    this.used.delete(from);
    this.submissions.delete(from);
  }

  /** With its scenarios and papers, which take the place of those it had. */
  putNote(one: ResearchNote): void { this.notes.set(one.id, { ...one, scenarios: uniqueRefs(one.scenarios), papers: unique(one.papers) }); }

  /** What was filed for it is kept, in case it comes back. */
  removeNote(id: string): void { this.notes.delete(id); }

  /** An empty title leaves the paper as it is. */
  putPaper(one: Paper): void { if (!this.papers.has(one.id) || one.title) this.papers.set(one.id, one); }

  /** Takes out every note that does not stand where `stands` says, and the papers that only those named. */
  forgetNotes(stands: ((note: ResearchNote) => boolean) | null): number {
    const gone = [...this.notes.values()].filter(one => !stands?.(one));
    for (const one of gone) this.notes.delete(one.id);
    if (gone.length) {
      const linked = new Set([...this.notes.values()].flatMap(one => one.papers));
      for (const id of [...this.papers.keys()]) if (!linked.has(id)) this.papers.delete(id);
    }
    return gone.length;
  }

  /** Takes scenarios out in which there is nothing any more. */
  forgetScenarios(scenarios: readonly ScenarioRef[]): void {
    const taken = new Set([...this.submissions.values()].map(one => scenarioId(one.scenario)));
    for (const ref of scenarios) if (!taken.has(scenarioId(ref))) this.scenarios.delete(scenarioId(ref));
  }

  putAsked(one: Asked): void { this.asked.set(askedKey(one.submission, one.name), one); }
  putUsed(submission: string, markers: readonly string[]): void { this.used.set(submission, [...markers]); }

  // ── filings ──

  private has(subject: FilingSubject): boolean { return (subject.kind === 'note' ? this.notes : this.submissions).has(subject.id); }
  hasSubmission(id: string): boolean { return this.submissions.has(id); }

  filing(subject: FilingSubject, term: string): Filing | null { return this.filings.get(filingId({ subject, term })) ?? null; }

  /** The only way a filing gets in, apart from taking a change back. Null when nothing changed. */
  file(fresh: Filing): FilingChange | null {
    if (!this.has(fresh.subject)) throw new Refused(`Nothing was filed. The workbench has no ${fresh.subject.kind} with the id ${fresh.subject.id}.`);
    const old = this.filing(fresh.subject, fresh.term);
    // The same but for the date changes nothing.
    if (old && (sameFiling({ ...old, date: fresh.date }, fresh) || !mayReplace(fresh, old))) return null;
    this.write(fresh, fresh.subject, fresh.term);
    return { before: old, after: fresh };
  }

  /** Without asking whether it is allowed. Null takes it away. */
  write(one: Filing | null, subject: FilingSubject, term: string): void {
    const id = filingId({ subject, term });
    if (one) this.filings.set(id, one); else this.filings.delete(id);
  }

  // ── proposed names ──

  allProposals(): Proposal[] { return this.proposals; }
  anyProposal(id: string): Proposal | null { return this.proposals.find(one => one.id === id) ?? null; }

  /** One that waits for an answer. A dropped one is not in the list any more. */
  proposal(id: string): Proposal {
    const one = this.anyProposal(id);
    if (!one || one.isDropped) throw new Refused(GONE);
    return one;
  }

  private named(words: string, but = ''): Proposal | null { return this.proposals.find(one => one.id !== but && plainOf(one.name) === words) ?? null; }
  private change(one: Proposal): void { this.proposals = this.proposals.map(old => (old.id === one.id ? one : old)); }
  deleteProposal(id: string): void { this.proposals = this.proposals.filter(one => one.id !== id); }

  /** `again` is for what you do yourself: then a name you dropped before is open again. Null when that name was dropped and this is
   *  not you. */
  propose(fresh: Proposal, again = false): Proposal | null {
    const words = plainOf(fresh.name), known = this.named(words);
    let one: Proposal;
    if (known && !known.isDropped) {
      one = known.about ? known : { ...known, about: fresh.about };
    } else {
      if (known) {
        if (!again && fresh.by !== 'you') return null;
        this.deleteProposal(known.id);
      }
      one = { id: fresh.id, name: fresh.name, about: fresh.about, parents: [], submissions: [], by: fresh.by, byName: fresh.byName, isDropped: false };
      // An id can come twice only from a caller's mistake. The later one takes its place.
      this.deleteProposal(one.id);
      this.proposals = [...this.proposals, one];
    }
    // Only submissions there are: a model can make up an id, and then the proposal could never be accepted.
    one = {
      ...one, parents: unique([...one.parents, ...fresh.parents]),
      submissions: unique([...one.submissions, ...fresh.submissions.filter(id => this.submissions.has(id))]),
    };
    this.change(one);
    return this.proposal(one.id);
  }

  /** Joins it with the one that has that name, if there is one, and gives what it is now. */
  rename(id: string, name: string): Proposal {
    const one = { ...this.proposal(id), name }, words = plainOf(name), other = this.named(words, id);
    if (!other || other.isDropped) {
      // A name you dropped before is open again, because now you gave it yourself.
      if (other) this.deleteProposal(other.id);
      this.change(one);
      return one;
    }
    this.deleteProposal(id);
    return this.propose(one, true) ?? one;
  }

  drop(id: string): void { this.change({ ...this.proposal(id), isDropped: true }); }

  /** Puts a name back exactly as it was, or takes away the one with this id when there was none. False, and nothing is changed, when
   *  another one has that name by now. */
  restore(one: Proposal | null, id: string): boolean {
    if (!one) { this.deleteProposal(id); return true; }
    if (this.named(plainOf(one.name), id)) return false;
    const kept = { ...one, parents: unique(one.parents), submissions: unique(one.submissions) };
    // It keeps its place in the list when it is still there.
    if (this.anyProposal(id)) this.change(kept); else this.proposals = [...this.proposals, kept];
    return true;
  }

  /** Does some work on the names, and says what it changed: first those that are gone, then those that are different, then the new
   *  ones. Undone from the end, each name is free again before the one that had it before comes back. */
  tracked<Value>(work: () => Value): { value: Value; names: ProposalChange[] } {
    const before = this.proposals, value = work(), after = this.proposals;
    const old = new Map(before.map(one => [one.id, one])), now = new Map(after.map(one => [one.id, one]));
    const gone = before.filter(one => !now.has(one.id)).map((one): ProposalChange => ({ before: one, after: null }));
    const other = after.filter(one => old.has(one.id) && !sameProposal(old.get(one.id), one)).map((one): ProposalChange => ({ before: old.get(one.id) ?? null, after: one }));
    return { value, names: [...gone, ...other, ...after.filter(one => !old.has(one.id)).map((one): ProposalChange => ({ before: null, after: one }))] };
  }
}

const askedKey = (submission: string, name: string): string => `${submission}\u0000${name}`;
const unique = (ids: readonly string[]): string[] => [...new Set(ids)];
function uniqueRefs(refs: readonly ScenarioRef[]): ScenarioRef[] {
  const seen = new Set<string>();
  return refs.filter(ref => !seen.has(scenarioId(ref)) && seen.add(scenarioId(ref)));
}
/** Refuses a name that is none. */
function plainOf(name: string): string {
  const words = plainProposalName(name);
  if (!words) throw new Refused(NAMELESS);
  return words;
}

/** One change, all of it or none of it. */
function changed<Value extends object>(books: WorkbenchBooks, work: (draft: Draft) => Value): Answer<Value & { books: WorkbenchBooks }> {
  const draft = new Draft(books);
  try {
    const value = work(draft);
    return { ...value, books: draft.books() };
  } catch (error) {
    if (error instanceof Refused) return { problem: error.message } satisfies Problem;
    throw error;
  }
}

// ── Writing ──

/**
 * Writes all of a batch or, when something is wrong, none of it. Filings that the rules do not allow are left out; `changes` has
 * those that changed something, with what was there before, for whoever wants to take it back. `proposed` is what the names in it
 * are now, each once: one may have been proposed before, and one that you dropped is missing.
 */
export function writeBatch(books: WorkbenchBooks, batch: WorkbenchBatch): Answer<{ books: WorkbenchBooks; changes: WorkbenchChanges; proposed: Proposal[] }> {
  return changed(books, draft => {
    batch.scenarios?.forEach(one => draft.putScenario(one));
    batch.submissions?.forEach(one => draft.putSubmission(one));
    batch.moved?.forEach(one => draft.move(one.attempt, one.to));
    batch.notes?.forEach(one => draft.putNote(one));
    batch.goneNotes?.forEach(id => draft.removeNote(id));
    batch.papers?.forEach(one => draft.putPaper(one));
    const filings = (batch.filings ?? []).flatMap(one => draft.file(one) ?? []);
    const fresh = batch.proposals ?? [];
    const none: { value: string[]; names: ProposalChange[] } = { value: [], names: [] };
    const { value: ids, names } = fresh.length ? draft.tracked((): string[] => fresh.flatMap(one => draft.propose(one)?.id ?? [])) : none;
    batch.asked?.forEach(one => draft.putAsked(one));
    for (const [submission, markers] of Object.entries(batch.used ?? {})) draft.putUsed(submission, markers);
    return { changes: { filings, names }, proposed: draft.allProposals().filter(one => !one.isDropped && ids.includes(one.id)) };
  });
}

/** Files some. The answer has only those that changed something: the rules may have kept the others out, or they said nothing new.
 *  A subject that is not there refuses all of them. */
export function file(books: WorkbenchBooks, filings: readonly Filing[]): Answer<{ books: WorkbenchBooks; changes: FilingChange[] }> {
  return changed(books, draft => ({ changes: filings.flatMap(one => draft.file(one) ?? []) }));
}

/**
 * Takes a filing away as if nobody had said anything, which is not the same as refusing it. `change` is null when there is none, or
 * `by` may not. The same rule as for changing one: yours are yours, and nobody undoes what a filer who knows better said.
 */
export function unfile(books: WorkbenchBooks, subject: FilingSubject, term: string, by: Filer): { books: WorkbenchBooks; change: FilingChange | null } {
  const draft = new Draft(books), old = draft.filing(subject, term);
  if (!old || rankOf(by) < rankOf(old.by)) return { books, change: null };
  draft.write(null, subject, term);
  return { books: draft.books(), change: { before: old, after: null } };
}

/**
 * Undoes changes, the last one first: filings, and accepting, dropping, renaming and proposing a name. One that somebody has
 * changed again since is left as it is now, and so is a name whose place is taken. The answer's `changes` undo this in turn, which
 * is how to do them again.
 */
export function takeBack(books: WorkbenchBooks, changes: WorkbenchChanges): { books: WorkbenchBooks; changes: WorkbenchChanges } {
  const draft = new Draft(books);
  const names = [...changes.names].reverse().flatMap((change): ProposalChange[] => {
    const id = (change.after ?? change.before)?.id;
    if (id === undefined || !sameProposal(draft.anyProposal(id), change.after)) return [];
    try { if (!draft.restore(change.before, id)) return []; } catch (error) { if (error instanceof Refused) return []; throw error; }
    return [{ before: change.after, after: change.before }];
  });
  const filings = [...changes.filings].reverse().flatMap((change): FilingChange[] => {
    const one = change.after ?? change.before;
    if (!one || !sameFiling(draft.filing(one.subject, one.term), change.after)) return [];
    draft.write(change.before, one.subject, one.term);
    return [{ before: change.after, after: change.before }];
  });
  return { books: draft.books(), changes: { filings, names } };
}

/** True when there is nothing in it to take back. */
export function isEmptyChanges(changes: WorkbenchChanges): boolean { return !changes.filings.length && !changes.names.length; }

// ── Proposed names ──

/**
 * Keeps a name for later. One that is there already, whatever its capitals and accents, gets the submissions and is returned
 * instead. `proposal` is null when you dropped that name before: then only you can bring it back.
 */
export function propose(books: WorkbenchBooks, proposal: Proposal): Answer<{ books: WorkbenchBooks; proposal: Proposal | null }> {
  return changed(books, draft => ({ proposal: draft.propose(proposal) }));
}

/** Joins it with the one that has that name, if there is one, and gives what it is now. takeBack undoes it. */
export function renameProposal(books: WorkbenchBooks, id: string, name: string): Answer<{ books: WorkbenchBooks; proposal: Proposal; changes: WorkbenchChanges }> {
  return changed(books, draft => {
    const { value, names } = draft.tracked(() => draft.rename(id, name));
    return { proposal: value, changes: { filings: [], names } };
  });
}

/** The name is not proposed again. takeBack undoes it. */
export function dropProposal(books: WorkbenchBooks, id: string): Answer<{ books: WorkbenchBooks; changes: WorkbenchChanges }> {
  return changed(books, draft => ({ changes: { filings: [], names: draft.tracked(() => draft.drop(id)).names } }));
}

/**
 * You accepted it, and it is a term now: its submissions are filed under that term in your name. takeBack undoes it. A submission
 * that is not here any more is passed over.
 */
export function acceptProposal(books: WorkbenchBooks, id: string, term: string, date: IsoDate = new Date().toISOString()): Answer<{ books: WorkbenchBooks; changes: WorkbenchChanges }> {
  return changed(books, draft => {
    const there = draft.proposal(id).submissions.filter(one => draft.hasSubmission(one));
    const filings = there.flatMap(one => draft.file(newFiling({ kind: 'submission', id: one }, term, 'you', 'filed', { date })) ?? []);
    return { changes: { filings, names: draft.tracked(() => draft.deleteProposal(id)).names } };
  });
}

// ── Notes and scenarios that went ──

/**
 * Takes out every note for which `stands` says no, and the papers that only those named; all of them when there is no folder any
 * more, which is null. Says how many went. The files are not touched, and what was filed for the notes is kept in case their
 * folder is chosen again.
 */
export function forgetNotes(books: WorkbenchBooks, stands: ((note: ResearchNote) => boolean) | null): { books: WorkbenchBooks; gone: number } {
  const draft = new Draft(books), gone = draft.forgetNotes(stands);
  return gone ? { books: draft.books(), gone } : { books, gone };
}

/** Takes scenarios out in which there is nothing any more. */
export function forgetScenarios(books: WorkbenchBooks, scenarios: readonly ScenarioRef[]): WorkbenchBooks {
  if (!scenarios.length) return books;
  const draft = new Draft(books);
  draft.forgetScenarios(scenarios);
  return draft.books();
}
