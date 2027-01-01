/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The terms every library starts with, which are the glossary's, and how a term is written to library.json and read
 *          back. A term of the glossary that you changed is saved with your words. What the glossary knows about it beyond that,
 *          such as its family and its papers, is saved only when it differs, so that a later version of the glossary still
 *          reaches it, and a file from before those things existed opens as it always did. Also: a term found by what somebody
 *          calls it, the order of the list, what a search adds for a main technique, a copy, and a technique made from a
 *          proposed name. Ported from LibraryTechniques.swift, Library.swift (term(named:), place) and the rules in
 *          LibraryModel.swift (listed, matches, duplicate) and WorkbenchModel.swift (technique(from:in:)).
 * SRP/DRY check: Pass - the terms themselves are in glossary.json, read by glossary-terms.ts. No store and no screen: the
 *          Library's own files (library/items.ts, library/techniques.ts) take these rules over in the next wave.
 */
import type { IsoDate, LibraryId, LibraryTerm, Proposal, SavedTechnique, TermExtras } from '../contracts';
import { compareNaturally } from './characters';
import { plainText } from './glossary-plain';
import { GLOSSARY_GROUPS, GLOSSARY_TERMS, familiesIn, glossaryTerm, isGlossaryTerm } from './glossary-terms';
import { TechniqueOutline } from './technique-outline';

/** As they come. The Notes screen shows the techniques among them. */
export const BUILT_IN_TERMS: readonly LibraryTerm[] = GLOSSARY_TERMS;

const EXTRAS = ['group', 'family', 'under', 'aliases', 'origin', 'parents', 'papers'] as const satisfies readonly (keyof TermExtras)[];

/** A new term of your own. One you add yourself is something you saw, unless you say otherwise. */
export function newTerm(id: LibraryId, changed: IsoDate): LibraryTerm {
  return {
    id, name: '', about: '', when: '', example: '', tags: [], needsEncoding: false, isHidden: false, changed,
    group: 'technique', family: '', under: '', aliases: [], origin: 'observed', parents: [], papers: [], isOutOfReach: false,
  };
}

// ── library.json ──

/** A term as the file has it, with everything filled in. What is not in the file is as the glossary has it, or as in a new one. */
export function openedTerm(saved: SavedTechnique): LibraryTerm {
  const from = glossaryTerm(saved.id);
  const { id, name, about, when, example, tags, needsEncoding, isHidden, changed } = saved;
  return {
    id, name, about, when, example, tags, needsEncoding, isHidden, ...(changed === undefined ? {} : { changed }),
    group: saved.group ?? from?.group ?? 'technique', family: saved.family ?? from?.family ?? '', under: saved.under ?? from?.under ?? '',
    aliases: saved.aliases ?? from?.aliases ?? [], origin: saved.origin ?? from?.origin ?? 'observed',
    parents: saved.parents ?? from?.parents ?? [], papers: saved.papers ?? from?.papers ?? [],
    // Only the glossary says so, never the file.
    isOutOfReach: from?.isOutOfReach ?? false,
  };
}

/** A term as it is written. Each of the seven extras is left out when it is still the glossary's; a term of your own has them all. */
export function savedTerm(term: LibraryTerm): SavedTechnique {
  const from = glossaryTerm(term.id);
  const { id, name, about, when, example, tags, needsEncoding, isHidden, changed } = term;
  const saved: SavedTechnique = { id, name, about, when, example, tags, needsEncoding, isHidden, ...(changed === undefined ? {} : { changed }) };
  const kept: Partial<TermExtras> = {};
  for (const part of EXTRAS) if (!from || !samePart(term[part], from[part])) Object.assign(kept, { [part]: term[part] });
  return { ...saved, ...kept };
}

function samePart(one: string | readonly string[], two: string | readonly string[]): boolean {
  if (typeof one === 'string' || typeof two === 'string') return one === two;
  return one.length === two.length && one.every((part, at) => part === two[at]);
}

/** The terms of a library that was read: yours in place of the one it was made from, then your own. One the app no longer brings is
 *  an ordinary term from then on. */
export function openedTerms(saved: readonly SavedTechnique[]): LibraryTerm[] {
  const mine = new Map<string, SavedTechnique>();
  for (const one of saved) if (!mine.has(one.id)) mine.set(one.id, one);
  return [
    ...GLOSSARY_TERMS.map(one => { const own = mine.get(one.id); return own ? openedTerm(own) : one; }),
    ...saved.filter(one => !isGlossaryTerm(one.id)).map(openedTerm),
  ];
}

/** What of the terms goes into the file. A built-in one as it came is left out, so a better description in a later version
 *  reaches everybody. */
export function savedTerms(terms: readonly LibraryTerm[]): SavedTechnique[] {
  return terms.filter(one => !isGlossaryTerm(one.id) || one.changed !== undefined).map(savedTerm);
}

// ── finding and listing ──

/** A term by its id, with or without the part that all of them begin with, by its name, or by another name for it. */
export function termNamed<Term extends Pick<LibraryTerm, 'id' | 'name' | 'aliases'>>(terms: readonly Term[], said: string): Term | null {
  const wanted = said.trim();
  const byId = terms.find(one => one.id === wanted) ?? terms.find(one => one.id === `technique-${wanted}`);
  if (byId) return byId;
  const plain = plainText(wanted);
  if (!plain) return null;
  return terms.find(one => plainText(one.name) === plain) ?? terms.find(one => one.aliases.some(alias => plainText(alias) === plain)) ?? null;
}

/** Where a term belongs, and its other names. The Library's search looks through this together with the tags. */
export function placeWordsOfTerm(term: Pick<LibraryTerm, 'needsEncoding' | 'family' | 'aliases'>): string {
  return [term.needsEncoding ? 'needs encoding' : '', term.family, ...term.aliases].join('\n');
}

/** In the order of the list: by group, the families in the glossary's order, those of your own after them, and what stands under no
 *  heading first, because that is mostly what you just added. The shelf shows only some of them at a time; see technique-shelf.ts. */
export function listedTerms<Term extends Pick<LibraryTerm, 'group' | 'family' | 'isHidden'>>(terms: readonly Term[], showsHidden: boolean): Term[] {
  const shown = terms.filter(one => showsHidden || !one.isHidden);
  return GLOSSARY_GROUPS.flatMap(group => {
    const families = new Map<string, Term[]>();
    for (const one of shown) if (one.group === group) families.set(one.family, [...(families.get(one.family) ?? []), one]);
    const known = familiesIn(group), own = [...families.keys()].filter(family => family && !known.includes(family)).sort(compareNaturally);
    return ['', ...known, ...own].flatMap(family => families.get(family) ?? []);
  });
}

/**
 * What a search found, with the parts of any main technique among it whose name or other names hold every word: whoever asks for a
 * main technique by its name means what is beneath it as well. That comes last. Hidden terms are left out.
 */
export function withPartsOfMains(found: readonly string[], query: string, terms: readonly LibraryTerm[], outline: TechniqueOutline): string[] {
  const words = query.split(/\s+/).filter(Boolean).map(plainText), byId = new Map<string, LibraryTerm>(terms.map(one => [one.id, one])), seen = new Set(found);
  const ids = [...found];
  for (const id of found) {
    const parts = outline.partsOf(id), one = byId.get(id);
    if (!parts.length || !one) continue;
    const names = plainText([one.name, ...one.aliases].join('\n'));
    if (words.every(word => names.includes(word))) ids.push(...parts.filter(part => !seen.has(part)));
  }
  return ids.filter(id => !byId.get(id)?.isHidden);
}

// ── new ones made from others ──

/** A copy of a term under a new id. No textbook has your copy, and its papers are about the other one. */
export function copyOfTerm(term: LibraryTerm, id: LibraryId, changed: IsoDate): LibraryTerm {
  const copy: LibraryTerm = { ...term, id, name: `${term.name} copy`, isHidden: false, changed, isOutOfReach: false };
  return term.origin === 'textbook' ? { ...copy, origin: 'observed', papers: [] } : copy;
}

/** The technique a proposed name becomes when you accept it. Made of parts of one main technique, it belongs there too. */
export function techniqueFromProposal(proposal: Pick<Proposal, 'name' | 'about' | 'parents'>, terms: readonly LibraryTerm[], id: LibraryId, changed: IsoDate): LibraryTerm {
  // Only what is still in the library. It was made of these when a model said so.
  const parents = terms.filter(one => proposal.parents.includes(one.id));
  const outline = new TechniqueOutline(terms), above = new Set(parents.map(one => outline.mainOf(one.id)));
  const main = above.size === 1 ? [...above][0] : null;
  return {
    ...newTerm(id, changed), name: proposal.name, about: proposal.about, parents: parents.map(one => one.id),
    origin: parents.length ? 'hybrid' : 'observed', family: parents[0]?.family ?? '',
    // Any other stands by itself.
    under: main !== null && outline.mains.includes(main) ? main : '',
  };
}
