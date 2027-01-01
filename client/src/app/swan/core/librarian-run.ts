/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Has the librarian file submissions, one question at a time: everything that waits, one submission, or one series. It
 *          says how far it is, can be stopped, and goes on with what was not asked yet, also after the app was closed. What the
 *          model refused or could not answer is counted and never guessed, and what came of each question is written down, so
 *          that a few that always fail do not hold up the others. Also the rules of "File new submissions by itself": which ones,
 *          how many at a time, and for which librarian. Ported from LibrarianRun.swift, without what belongs to a screen.
 * SRP/DRY check: Pass - no store and no model here: who is asked, how it is asked and where things are written come in as a desk.
 *          The question, the order and reading the answer are librarian-question.ts and librarian-answer.ts; what an answer may
 *          change is workbench-filing.ts's rule.
 */
import type { Answer, Asked, AskedAnswer, FilingChange, IsoDate, LibraryTerm, PlainMessage, Proposal, Submission, WorkbenchBatch, WorkbenchBooks, WorkbenchChanges } from '../contracts';
import { readAnswer } from './librarian-answer';
import { type LibrarianProblem, answerOfProblem } from './librarian-call';
import { askedBySubmission, correctionsIn, inTurn, librarianMessages, submissionTexts, waitingIn } from './librarian-question';
import { proposalsOf, submissionWith } from './workbench-documents';
import type { TextsReader } from './workbench-sort';
import { timeOf } from './workbench-values';

/** How many submissions it takes by itself at once. */
export const MOST_BY_ITSELF = 25;
/** After this many answers in a row that came to nothing, the next would most likely be no better. */
export const PATIENCE = { failed: 3, refused: 10 } as const;

// ── How a run is going ──

/**
 * How a run is going. All but `filed` and `suggested` are submissions that stay where they are. `filed`: submissions that got at
 * least one filing; `suggested`: those that only got suggestions. `unplaced`: read and answered, but nothing on the list fitted;
 * `named`: of these, those that got a proposed name.
 */
export interface RunCount {
  done: number; of: number; filed: number; suggested: number; unplaced: number; named: number;
  refused: number; unclear: number; tooLong: number; missing: number; failed: number;
}

export function newCount(of = 0): RunCount {
  return { done: 0, of, filed: 0, suggested: 0, unplaced: 0, named: 0, refused: 0, unclear: 0, tooLong: 0, missing: 0, failed: 0 };
}

/** Such as "30 filed, 6 for you to confirm, 3 refused by the model". */
export function countWords(count: RunCount): string {
  const parts: [number, string][] = [
    [count.filed, 'filed'], [count.suggested, 'for you to confirm'], [count.named, 'with a proposed name'], [count.unplaced, 'fit nothing on the list'],
    [count.refused, 'refused by the model'], [count.unclear, 'with an answer that could not be read'], [count.tooLong, 'too long for the model'],
    [count.missing, 'whose text was not found'], [count.failed, 'without an answer'],
  ];
  const said = parts.filter(([number]) => number > 0).map(([number, words]) => `${number} ${words}`);
  return said.length ? said.join(', ') : 'Nothing filed yet';
}

/** Counts submissions for which nothing came of the question. One that was answered is counted by what the answer said. */
export function counted(count: RunCount, answer: AskedAnswer, number: number): RunCount {
  switch (answer) {
    case 'answered': return count;
    case 'refused': return { ...count, refused: count.refused + number };
    case 'unclear': case 'empty': return { ...count, unclear: count.unclear + number };
    case 'tooLong': return { ...count, tooLong: count.tooLong + number };
    case 'missing': return { ...count, missing: count.missing + number };
    case 'failed': return { ...count, failed: count.failed + number };
  }
}

// ── What to ask about ──

/**
 * What the button would ask about, in turn: what this librarian was not asked yet, then what only failed before or, when it was
 * asked about everything, all that still waits, beginning with what was asked longest ago. Each group is one question. `name` is
 * the librarian's, or null while nobody is picked.
 */
export function waitingFor(books: WorkbenchBooks, name: string | null): { groups: string[][]; isAgain: boolean } {
  const waiting = waitingIn(books).map(group => group.map(one => one.id));
  return name === null ? { groups: waiting, isAgain: false } : inTurn(waiting, askedBySubmission(books.filings.asked), name);
}

/**
 * What "File new submissions by itself" is kept as: the librarian it was turned on for, and whether that one ran at home then.
 * When you pick another one, or this one runs somewhere else now, your texts must not go there unasked. `id` is the model's id.
 */
export function byItselfKey(id: string, staysHome: boolean): string { return `${id} ${staysHome ? 'home' : 'away'}`; }

/**
 * What goes to the librarian by itself after a round of sorting: only what was sent since the switch was turned on, which is
 * `since`, and never the same one twice. Whatever came of it, nothing goes to the same librarian a second time without your press
 * of the button. Looked at for each submission and not for its series, whose older ones were never asked about.
 */
export function newByItself(books: WorkbenchBooks, name: string, since: IsoDate, most = MOST_BY_ITSELF): string[][] {
  const asked = askedBySubmission(books.filings.asked), from = timeOf(since) ?? Infinity;
  const isNew = (one: Submission) => (timeOf(one.last) ?? -Infinity) >= from && !asked.get(one.id)?.some(record => record.name === name);
  const few: string[][] = [];
  let room = most;
  for (const group of waitingIn(books)) {
    if (room <= 0) break;
    const fresh = group.filter(isNew).slice(-room);
    if (fresh.length) few.push(fresh.map(one => one.id));
    room -= fresh.length;
  }
  return few;
}

// ── Asking ──

/** Who has the job. `id`: the model's id, by which it is known again. `staysHome`: what it is asked stays on machines of your own. */
export interface LibrarianNow { id: string; name: string; staysHome: boolean; }

/** Everything a run needs from the app. The run keeps nothing itself, so what you file or send meanwhile is seen at each question. */
export interface LibrarianDesk {
  /** The workbench's two documents as they are now. */
  books(): WorkbenchBooks;
  /** Writes a batch in one go, as workbench-filing.ts's writeBatch does, and keeps the result. */
  write(batch: WorkbenchBatch): Promise<Answer<{ changes: WorkbenchChanges; proposed: Proposal[] }>>;
  /** The library's terms as they are now. */
  terms(): readonly LibraryTerm[];
  /** Who has the role now. Null when nobody has. */
  librarian(): LibrarianNow | null;
  /** The texts of attempts, from wherever they are kept. */
  texts: TextsReader;
  /** One question to the librarian, as librarian-call.ts's askLibrarian answers it. `signal` stops it. */
  ask(messages: PlainMessage[], signal: AbortSignal): Promise<{ text: string } | LibrarianProblem>;
}

export interface RunSettings {
  /** The questions went out by themselves, without a press of the button. */
  byItself?: boolean;
  /** Leaves out what was filed since, by you or an assistant. A press of Ask on one submission or series is meant for what is
   *  filed already too. */
  onlyWaiting?: boolean;
  /** Stops it. The question under way is ended, and the next time it goes on from there. */
  signal?: AbortSignal;
  /** Called whenever the count changes. */
  progress?: (count: RunCount) => void;
}

/**
 * What a run came to. `ended`: why it ended before it was through, in a sentence; null when it got through. `changes`: every filing
 * it changed, so that the whole run can be taken back in one go. `said`: one line for that step, such as "{name}: 30 filed."
 */
export interface RunResult { count: RunCount; ended: string | null; changes: FilingChange[]; said: string; }

export const RUN_STOPPED = 'Stopped. The next time it goes on from here.';

/**
 * Asks `one` about these groups, one question for each. Never rejects. One run at a time: start the next only when this one has
 * answered. The caller makes sure that somebody is picked, and says so otherwise (librarian-call.ts, LIBRARIAN_NOT_PICKED).
 */
export async function runLibrarian(groups: readonly (readonly string[])[], one: LibrarianNow, desk: LibrarianDesk, settings: RunSettings = {}): Promise<RunResult> {
  const { byItself = false, onlyWaiting = false, progress = () => {} } = settings, signal = settings.signal ?? new AbortController().signal;
  const changes: FilingChange[] = [];
  let count = newCount(groups.reduce((sum, group) => sum + group.length, 0)), failed = 0, refused = 0;
  const tell = (next: RunCount) => { count = next; progress(count); };
  const over = (ended: string | null): RunResult => ({ count, ended, changes, said: `${one.name}: ${countWords(count)}.` });
  /** Writes down what came of a question, and counts it. A sentence when that could not be written. */
  const note = async (answer: AskedAnswer, ids: readonly string[], isCounted = true): Promise<string | null> => {
    if (isCounted) tell(counted(count, answer, ids.length));
    const date = new Date().toISOString();
    const written = await desk.write({ asked: ids.map((submission): Asked => ({ submission, name: one.name, answer, date })) });
    return 'problem' in written ? written.problem : null;
  };
  progress(count);

  for (const group of groups) {
    if (signal.aborted) return over(RUN_STOPPED);
    /** This one is through, whatever came of it. */
    const through = () => tell({ ...count, done: count.done + group.length });
    // As it is now: something may have been sent, filed or taken back since the run began, and a run can take hours.
    const before = desk.books(), waiting = onlyWaiting ? new Set(waitingIn(before).flat().map(each => each.id)) : new Set(group);
    const submissions = group.filter(id => waiting.has(id)).flatMap(id => submissionWith(before.workbench, id) ?? []);
    if (!submissions.length) { through(); continue; }

    const subjects = await submissionTexts(submissions, before, desk.texts);
    if (signal.aborted) return over(RUN_STOPPED);
    const found = new Set(subjects.map(each => each.submission.id)), lost = submissions.filter(each => !found.has(each.id)).map(each => each.id);
    if (lost.length) {
      const trouble = await note('missing', lost);
      if (trouble !== null) return over(trouble);
    }
    if (!subjects.length) { through(); continue; }

    const books = desk.books(), ids = subjects.map(each => each.submission.id);
    const messages = librarianMessages(subjects, desk.terms(), proposalsOf(books.filings), correctionsIn(books));
    // A text that was meant for one model must not go to another because you picked that one in the meantime. And what ran at
    // home when you pressed the button may not any more.
    const now = desk.librarian();
    if (!now || now.id !== one.id) return over(`You picked another librarian, so ${one.name} stopped.`);
    if (one.staysHome && !now.staysHome) return over(`Where ${one.name} runs has changed, so it stopped. Ask again if that is fine.`);
    /** Nothing came of it. A reason when the next question would most likely end the same way. */
    const nothing = async (answer: AskedAnswer, reason: string): Promise<string | null> => {
      // Written down before anything else, so that the next run goes on with the others.
      const trouble = await note(answer, ids);
      if (trouble !== null) return trouble;
      // An answer that cannot be read is one all the same, and says nothing about the next.
      failed = answer === 'failed' || answer === 'tooLong' || answer === 'empty' ? failed + 1 : 0;
      refused = answer === 'refused' ? refused + 1 : 0;
      if (refused >= PATIENCE.refused) return `${refused} in a row were refused, so it stopped. Another librarian may read them.`;
      return failed >= PATIENCE.failed ? reason : null;
    };
    if (signal.aborted) return over(RUN_STOPPED);   // nothing has gone out yet

    const answer = await desk.ask(messages, signal);
    if ('problem' in answer) {
      if (answer.code === 'cancelled' || signal.aborted) {
        // You stopped it, or the app closes. What the button asked has no record, so the button begins with it the next time. A
        // question that went out by itself is written down as failed, so that it does not go out by itself again.
        if (byItself) await note('failed', ids, false);
        return over(RUN_STOPPED);
      }
      const asked = answerOfProblem(answer.kind);
      // Nothing was sent, or nobody was there: that says nothing about the texts, and the next would go the same way.
      if (asked === null) { tell({ ...count, failed: count.failed + ids.length }); through(); return over(answer.problem); }
      const reason = await nothing(asked, answer.problem);
      through();
      if (reason !== null) return over(reason);
      continue;
    }

    // The techniques as they are now: you may have accepted a proposed name while the model was at work, and then it is not
    // proposed again.
    const read = readAnswer(answer.text, subjects, desk.terms(), one.name);
    if ('problem' in read) {
      const reason = await nothing(read.kind, read.problem);
      through();
      if (reason !== null) return over(reason);
      continue;
    }
    // A chat that went on while the model was at work is another submission now, and this answer is not about that one.
    const after = desk.books(), there = ids.filter(id => submissionWith(after.workbench, id) !== null), filings = read.filings.filter(each => there.includes(each.subject.id));
    const date = new Date().toISOString();
    const written = await desk.write({
      filings, proposals: there.length ? read.proposals : [], asked: there.map((submission): Asked => ({ submission, name: one.name, answer: 'answered', date })),
    });
    if ('problem' in written) { through(); return over(written.problem); }
    changes.push(...written.changes.filings);
    failed = refused = 0;
    const filed = new Set(filings.filter(each => each.state === 'filed').map(each => each.subject.id));
    const suggested = new Set(filings.map(each => each.subject.id).filter(id => !filed.has(id)));
    const rest = there.length - filed.size - suggested.size;
    // Only names that wait for you now. One that you dropped before is not back because the model said it again.
    tell({
      ...count, filed: count.filed + filed.size, suggested: count.suggested + suggested.size,
      unplaced: count.unplaced + (written.proposed.length ? 0 : rest), named: count.named + (written.proposed.length ? rest : 0),
    });
    through();
  }
  return over(null);
}
