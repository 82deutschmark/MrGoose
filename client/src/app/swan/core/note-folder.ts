/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The research folder as far as it takes no disk: where a note's id says it stands, whether a note stands in a folder,
 *          where each thing that is left out stands in the folder, and the sentences that say so. A note's id is its full path on
 *          this computer, as the backend makes it. Ported from ResearchNote.id and path in Workbench.swift, WorkbenchModel.places
 *          and leaveOut, and the words of NotesFolder in ResearchNotesView.swift.
 * SRP/DRY check: Pass - words and paths only. Walking the folder is the backend's (ResearchNotes.cs), reading the notes
 *          research-notes.ts, keeping folder and list the workbench's store.
 */

const SEPARATOR = '\\';

/** The folder with the separator that every path in it begins with: "C:\Notes\" for "C:\Notes" and for "C:/Notes/". */
export function folderStart(folder: string): string {
  const plain = folder.replaceAll('/', SEPARATOR).replace(/\\+$/, '');
  return plain + SEPARATOR;
}

/** The id of the note at this path in a folder. `path` has "/" between its parts, as the backend gives it. */
export function noteId(path: string, folder: string): string { return folderStart(folder) + path.replaceAll('/', SEPARATOR); }

/** The path in the folder, from an id, with "/" between its parts. Null when that note does not stand in it. */
export function pathOfNote(id: string, folder: string): string | null {
  const start = folderStart(folder);
  return id.toLowerCase().startsWith(start.toLowerCase()) ? id.slice(start.length).replaceAll(SEPARATOR, '/') : null;
}

/** True when the note with this id stands in the folder. Windows takes other capitals for the same. */
export function noteStandsIn(id: string, folder: string): boolean { return pathOfNote(id, folder) !== null; }

/** The last part of a path: the name of a folder or a file. */
export function lastPart(path: string): string {
  return path.replaceAll('/', SEPARATOR).replace(/\\+$/, '').split(SEPARATOR).at(-1) || path;
}

// ── What is left out ──

/**
 * Where each thing that is left out stands in a folder: "" for the folder itself or one around it, so that all of it is left out,
 * and null for what is not in there. `paths` are full paths.
 */
export function placesIn(paths: readonly string[], folder: string): (string | null)[] {
  const start = folderStart(folder), small = start.toLowerCase();
  return paths.map(path => {
    const place = folderStart(path);
    if (small.startsWith(place.toLowerCase())) return '';
    return place.toLowerCase().startsWith(small) ? place.slice(start.length, -1) : null;
  });
}

/** What the list of left-out things says for one of them. `place` is what `placesIn` gave for it. */
export function leftOutWords(path: string, place: string | null): string {
  if (place === '') return 'Everything in this folder';
  return place ?? `${path}, which is not in this folder. It counts only where a link leads there`;
}

/** The line under that list. */
export function leftOutSummary(places: readonly (string | null)[]): string {
  return !places.length ? 'Everything in it is read.' : places.includes('') ? 'So nothing in it is read.' : 'Everything else in it is read.';
}

/** The list with these full paths added, each once, whatever its capitals. The same list when none is new. */
export function withLeftOut(leavingOut: readonly string[], paths: readonly string[]): readonly string[] {
  const known = new Set(leavingOut.map(path => path.toLowerCase())), fresh: string[] = [];
  for (const path of paths) {
    if (known.has(path.toLowerCase())) continue;
    known.add(path.toLowerCase());
    fresh.push(path);
  }
  return fresh.length ? [...leavingOut, ...fresh] : leavingOut;
}
