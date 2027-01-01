/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The textbook glossary that comes with the app: techniques, surfaces, weaknesses, defences and measures, each with a
 *          line on what it means, and the papers they come from. About twenty techniques are main ones, and each of the others
 *          says which of them it is under. Read once from glossary.json. Every library starts with these terms.
 *          Ported from Glossary.swift.
 * SRP/DRY check: Pass - the terms are in glossary.json and nowhere else. The file is an exact copy of Swan Singer's and is never
 *          edited by hand. A person's own terms and changes are glossary-library.ts; what counts for a main technique is
 *          technique-outline.ts.
 */
import type { LibraryGroup, LibraryId, LibraryTerm, Paper, TermOrigin } from '../contracts';
import data from './glossary.json';

/** The file's own shape. Only what a glossary has: no examples, and nothing hidden or changed. */
interface GlossaryFile {
  groups: { id: LibraryGroup; name: string }[];
  terms: {
    id: string; name: string; about: string; group: LibraryGroup; family?: string; under?: string;
    aliases?: string[]; tags?: string[]; papers?: string[]; parents?: string[]; encoded?: boolean; outOfReach?: boolean; origin?: TermOrigin;
  }[];
  papers: Paper[];
}

const file = data as unknown as GlossaryFile;

/** The groups in the order they are shown. */
export const GLOSSARY_GROUPS: readonly LibraryGroup[] = file.groups.map(group => group.id);

/** In the file's order. All are the way they came, which a term shows by having no `changed`. */
export const GLOSSARY_TERMS: readonly LibraryTerm[] = file.terms.map((term): LibraryTerm => ({
  id: term.id as LibraryId, name: term.name, about: term.about, when: '', example: '', tags: term.tags ?? [],
  needsEncoding: term.encoded ?? false, isHidden: false,
  group: term.group, family: term.family ?? '', under: term.under ?? '', aliases: term.aliases ?? [],
  // A term of the glossary that says nothing of where it comes from is from the books.
  origin: term.origin ?? 'textbook', parents: term.parents ?? [], papers: term.papers ?? [], isOutOfReach: term.outOfReach ?? false,
}));

export const GLOSSARY_PAPERS: readonly Paper[] = file.papers;

// The first of two with the same id counts, as on the Mac.
const names = new Map<LibraryGroup, string>(), termsById = new Map<string, LibraryTerm>(), papersById = new Map<string, Paper>();
for (const group of file.groups) if (!names.has(group.id)) names.set(group.id, group.name);
for (const term of GLOSSARY_TERMS) if (!termsById.has(term.id)) termsById.set(term.id, term);
for (const paper of GLOSSARY_PAPERS) if (!papersById.has(paper.id)) papersById.set(paper.id, paper);

/** The glossary's own term with this id, as it came. Null for a term of your own. */
export function glossaryTerm(id: string): LibraryTerm | null { return termsById.get(id) ?? null; }

export function glossaryPaper(id: string): Paper | null { return papersById.get(id) ?? null; }

/** True for a term that comes with the app, also after you changed it. */
export function isGlossaryTerm(id: string): boolean { return termsById.has(id); }

/** What a group is called, such as "Techniques". */
export function groupName(group: LibraryGroup): string { return names.get(group) ?? group.charAt(0).toUpperCase() + group.slice(1); }

/** The headings of a group, in the order they first come. */
export function familiesIn(group: LibraryGroup): string[] {
  const found: string[] = [];
  for (const term of GLOSSARY_TERMS) if (term.group === group && term.family && !found.includes(term.family)) found.push(term.family);
  return found;
}
