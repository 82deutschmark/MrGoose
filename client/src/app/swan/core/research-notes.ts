/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Reads your research files into the workbench: every Markdown, text and PDF file of the folder you chose, where it
 *          stands and without changing it. Only new and changed files are read again, and files that went are taken out; what was
 *          filed for them is kept in case they come back. In each it finds the scenarios it is about, the papers it links to, and
 *          the terms of the library it names, which are filed in the rules' name and taken back when the note no longer says so.
 *          Notes of a folder that is not the chosen one any more are taken out. Also the search over the whole text, and taking
 *          all notes out again. Can be stopped, and goes on from there the next time. Ported from Librarian.readNotes in
 *          LibrarianNotes.swift and the notes' part of WorkbenchStore.swift.
 * SRP/DRY check: Pass - walking the folder, reading a file and searching the texts is the backend's (/api/swan/notes), what is
 *          found in one text note-reader.ts, what a write may change workbench-filing.ts. No store here: the workbench's two
 *          documents come in and go out, as with workbench-sort.ts.
 */
import type { Answer, Filing, FilingChange, IsoDate, LibraryTerm, NoteFile, ResearchNote, SwanBackend, WorkbenchBatch, WorkbenchBooks } from '../contracts';
import { compareExactly } from './characters';
import { glossaryPaper } from './glossary-terms';
import { lastPart, noteId, noteStandsIn } from './note-folder';
import { NoteReader } from './note-reader';
import { filingsOn, notesOf, scenariosOf } from './workbench-documents';
import { forgetNotes, unfile, writeBatch } from './workbench-filing';
import { newFiling, sameScenario } from './workbench-values';

/** The name the rule files under, for what a note names. */
export const NOTES_RULE = 'Names in notes';
/** How much is written at once, so that a round that is stopped has little to do again. */
const MOST_AT_ONCE = { notes: 50, characters: 1_000_000 } as const;
const USUAL_HITS = 200;

/** What one round of reading came to. The files are named by their path in the folder. */
export interface NotesRead {
  /** Files that were new or had changed, files that were the same as before, and notes whose file is gone or left out now. */
  read: number; unchanged: number; gone: number;
  /** Not read because they are too large, or because they could not be opened or are no text. What was read from such a file
   *  before is kept. A PDF with only pictures of pages is read, and has an empty text. */
  tooLarge: string[]; unreadable: string[];
  /** What was filed: which terms the notes name. */
  changes: FilingChange[];
}

/** What reading remembers from one round to the next, for as long as the app is open. Whoever calls keeps it; start with newNotesMemory(). */
export interface NotesMemory {
  /** Which terms and scenarios the notes were last searched for. When there are others, the notes that did not change are searched
   *  again too, from the text that is kept. */
  fingerprint: string | null;
}
export function newNotesMemory(): NotesMemory { return { fingerprint: null }; }

export interface NotesSettings {
  backend: Pick<SwanBackend, 'call'>;
  /** The library's terms, with your own among them. */
  terms: readonly LibraryTerm[];
  /** Folders or files that are not read, as full paths. */
  leavingOut?: readonly string[];
  memory: NotesMemory;
  /** How many notes are done, and how many there are to do. */
  progress?: (done: number, of: number) => void;
  /** Stops it between two files. What was read so far stays read. */
  signal?: AbortSignal;
  /** Called after each write that changed something, with the documents as they are then, so that they can be saved meanwhile. */
  written?: (books: WorkbenchBooks) => void;
}

/**
 * `stopped`: the signal ended it early. `warning`: why the round ended before it was through, in a sentence, as when the folder
 * could not be opened; its notes were left alone then, and those of another folder are taken out in any case.
 */
export interface NotesResult { books: WorkbenchBooks; read: NotesRead; stopped: boolean; warning?: string; }

function sameNote(one: ResearchNote, two: ResearchNote): boolean {
  return one.id === two.id && one.path === two.path && one.title === two.title && one.changed === two.changed && one.length === two.length
    && one.scenarios.length === two.scenarios.length && one.scenarios.every((ref, at) => sameScenario(ref, two.scenarios[at]))
    && one.papers.length === two.papers.length && one.papers.every((id, at) => id === two.papers[at]);
}

/**
 * One round of reading the notes in `folder`, which is a full path. Never rejects. One round at a time: start the next one only
 * when this one has answered, and with the documents it gave.
 */
export async function readNotes(books: WorkbenchBooks, folder: string, settings: NotesSettings): Promise<NotesResult> {
  const { backend, terms, leavingOut = [], memory, progress = () => {}, signal, written = () => {} } = settings;
  const read: NotesRead = { read: 0, unchanged: 0, gone: 0, tooLarge: [], unreadable: [], changes: [] };
  const over = (warning?: string): NotesResult => ({ books, read, stopped: signal?.aborted === true, ...(warning === undefined || signal?.aborted ? {} : { warning }) });
  const keepBooks = (next: WorkbenchBooks) => { if (next !== books) { books = next; written(books); } };

  // Those of another folder go in any case, also when this one cannot be opened.
  const others = forgetNotes(books, note => noteStandsIn(note.id, folder));
  keepBooks(others.books);
  read.gone = others.gone;
  const cleared = await backend.call('POST /api/swan/notes/forget', null, { outside: folder }, signal);
  if ('problem' in cleared) return over(cleared.problem);
  const listed = await backend.call('POST /api/swan/notes/files', null, { folder, leavingOut: [...leavingOut] }, signal);
  if ('problem' in listed) return over(listed.problem);

  const { files, closed } = listed, known = new Map(notesOf(books.workbench).map(note => [note.id, note]));
  const reader = new NoteReader(terms, scenariosOf(books.workbench).map(one => one.ref), listed.folder);
  read.unreadable = closed.map(path => path || lastPart(listed.folder)).sort(compareExactly);

  // What stands in a folder that could not be opened is not gone.
  const there = new Set(files.map(file => file.id)), kept = closed.map(path => path && noteId(path, listed.folder).toLowerCase());
  const isKept = (id: string) => kept.some(place => place === '' || id.toLowerCase() === place || id.toLowerCase().startsWith(`${place}\\`));
  const gone = [...known.keys()].filter(id => !there.has(id) && !isKept(id));
  if (gone.length) {
    const without = writeBatch(books, { goneNotes: gone });
    if ('problem' in without) return over(without.problem);
    keepBooks(without.books);
    read.gone += gone.length;
    // Only a copy is taken out there, so a refusal is no harm: the next round asks again.
    await backend.call('POST /api/swan/notes/forget', null, { ids: gone }, signal);
  }

  // A file whose text is not kept any more is read again, also when it did not change.
  const isSame = (file: NoteFile) => file.kept && known.get(file.id)?.changed === file.changed;
  const fresh = files.filter(file => !isSame(file)), same = files.filter(isSame);
  const isSameSearch = memory.fingerprint === reader.fingerprint, all = fresh.length + (isSameSearch ? 0 : same.length);
  read.unchanged = same.length;

  let batch: Required<Pick<WorkbenchBatch, 'notes' | 'papers' | 'filings'>> = { notes: [], papers: [], filings: [] };
  let named = new Map<string, Set<string>>(), waiting = 0, done = 0;
  /** A sentence when it could not be written. */
  const write = (): string | null => {
    const result = writeBatch(books, batch);
    if ('problem' in result) return result.problem;
    let next = result.books;
    read.changes.push(...result.changes.filings);
    // A rule only says what stands in the note, so it takes back what does not stand there any more.
    for (const [id, names] of named) {
      for (const old of filingsOn(next, { kind: 'note', id })) {
        if (old.by !== 'rule' || names.has(old.term)) continue;
        const taken = unfile(next, old.subject, old.term, 'rule');
        next = taken.books;
        if (taken.change) read.changes.push(taken.change);
      }
    }
    keepBooks(next);
    batch = { notes: [], papers: [], filings: [] };
    named = new Map();
    waiting = 0;
    return null;
  };
  const keep = (text: string, title: string, file: NoteFile, old?: ResearchNote): string | null => {
    const found = reader.read(text, file.path), date: IsoDate = new Date().toISOString();
    const note: ResearchNote = {
      id: file.id, path: file.path, title, changed: file.changed, length: old?.length ?? text.length, scenarios: found.scenarios, papers: found.papers.map(paper => paper.id),
    };
    if (!old || !sameNote(note, old)) batch.notes.push(note);
    // The glossary's own papers need no second copy.
    batch.papers.push(...found.papers.filter(paper => !glossaryPaper(paper.id)));
    batch.filings.push(...found.terms.map((term): Filing => newFiling({ kind: 'note', id: file.id }, term.id, 'rule', 'filed', { name: NOTES_RULE, why: term.why, date })));
    named.set(file.id, new Set(found.terms.map(term => term.id)));
    waiting += text.length;
    return named.size >= MOST_AT_ONCE.notes || waiting >= MOST_AT_ONCE.characters ? write() : null;
  };

  progress(0, all);
  for (const file of [...fresh, ...(isSameSearch ? [] : same)]) {
    if (signal?.aborted) break;
    const old = isSame(file) ? known.get(file.id) : undefined;
    if (file.tooLarge) read.tooLarge.push(file.path);
    else {
      const answer = await backend.call('POST /api/swan/notes/text', null, { folder: listed.folder, path: file.path }, signal);
      if ('problem' in answer) {
        // The backend did not answer, or refused a file that changed since it was listed. What was read is written, and the rest waits.
        return over(write() ?? answer.problem);
      }
      if (answer.text === null) { if (!old) read.unreadable.push(file.path); }
      else {
        const trouble = keep(answer.text, answer.title, file, old);
        if (trouble !== null) return over(trouble);
        if (!old) read.read++;
      }
    }
    progress(++done, all);
  }
  const trouble = write();
  if (trouble !== null) return over(trouble);
  // Only a round that got through has searched every note for these terms and scenarios.
  if (!signal?.aborted) memory.fingerprint = reader.fingerprint;
  return over();
}

/**
 * Takes every note out of the workbench and out of what is kept for searching, as when no folder is chosen any more. The files are
 * not touched, and what was filed for the notes is kept in case their folder is chosen again. `gone`: how many went.
 */
export async function forgetAllNotes(books: WorkbenchBooks, backend: Pick<SwanBackend, 'call'>, memory: NotesMemory): Promise<{ books: WorkbenchBooks; gone: number; warning?: string }> {
  const without = forgetNotes(books, null);
  memory.fingerprint = null;
  const cleared = await backend.call('POST /api/swan/notes/forget', null, { all: true });
  return { ...without, ...('problem' in cleared ? { warning: cleared.problem } : {}) };
}

/** A note that a search found, and the words around the first hit. */
export interface FoundNote { note: ResearchNote; glimpse: string; }

/**
 * The notes with every one of these words or with words that begin like them, best first. The title counts most, then the path.
 * Nothing for a search without words, and nobody is asked then.
 */
export async function searchNotes(books: WorkbenchBooks, backend: Pick<SwanBackend, 'call'>, query: string, most = USUAL_HITS, signal?: AbortSignal): Promise<Answer<{ hits: FoundNote[] }>> {
  if (!/\S/.test(query)) return { hits: [] };
  const found = await backend.call('POST /api/swan/notes/search', null, { query, most }, signal);
  if ('problem' in found) return found;
  const notes = new Map(books.workbench.notes.map(note => [note.id.toLowerCase(), note]));
  return { hits: found.hits.flatMap(({ id, glimpse }) => { const note = notes.get(id.toLowerCase()); return note ? [{ note, glimpse }] : []; }) };
}
