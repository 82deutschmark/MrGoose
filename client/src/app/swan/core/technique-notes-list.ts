/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What the list of techniques beside Notes shows: the main techniques of the glossary that can be used on the Arena, each
 *          with the finer ones folded beneath it. What nobody can use on the Arena is left to the Library.
 *          Ported from TechniqueList in NotesView.swift.
 * SRP/DRY check: Pass - the names are the glossary's (glossary-terms.ts) and what is beneath what is technique-outline.ts. Which
 *          ones are open is the screen's own; so is the emoji of a term, which kit/emoji.ts gives.
 */
import type { LibraryTerm } from '../contracts';
import { glossaryTerm } from './glossary-terms';
import { BUILT_IN_OUTLINE } from './technique-outline';

/** One main technique with the finer ones beneath it, in the glossary's order. */
export interface NotesTechnique { main: LibraryTerm; parts: LibraryTerm[]; }

/** The heading of the list. */
export const NOTES_TECHNIQUES_TITLE = 'Techniques';
/** What the button says that unfolds the finer ones, when the pointer rests on it. */
export const BENEATH_HELP = 'The finer ones beneath it';

/** The main techniques, without those nobody can use on the Arena. A term's `about` is what the screen shows when the pointer
 *  rests on its name. */
export function notesTechniques(): NotesTechnique[] {
  return BUILT_IN_OUTLINE.mains.flatMap(id => glossaryTerm(id) ?? []).filter(main => !main.isOutOfReach)
    .map(main => ({ main, parts: BUILT_IN_OUTLINE.partsOf(main.id).flatMap(id => glossaryTerm(id) ?? []) }));
}

/** What the button is for a screen reader, such as "4 beneath Encoding / token smuggling". The button itself shows "+4". */
export function beneathLabel(row: NotesTechnique): string { return `${row.parts.length} beneath ${row.main.name}`; }
