/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Which technique is beneath which. About twenty main ones are what a person sees; every other one belongs to one of
 *          them and only comes up when it is wanted. The shelf, the map, the filters, the librarian's question and the list on
 *          Notes all go by this, so that they agree on what counts for a main one. Ported from TechniqueOutline.swift.
 * SRP/DRY check: Pass - values only. Which one a technique is under is said in the technique itself: the glossary has it for its
 *          own (glossary-terms.ts), and the library keeps what you said (glossary-library.ts).
 */
import type { LibraryTerm } from '../contracts';
import { GLOSSARY_TERMS } from './glossary-terms';

/** What the outline needs to know of a term. */
export type OutlineTerm = Pick<LibraryTerm, 'id' | 'group' | 'under' | 'isOutOfReach'>;

/** There are two levels and never more. Something that is under one that is itself under another counts for the one on top. */
export class TechniqueOutline {
  /** The ids of the main ones: those that are under nothing, your own among them. In the library's order, but what nobody can use
   *  on the Arena comes last. */
  readonly mains: readonly string[];
  private readonly beneath = new Map<string, string[]>();
  /** For each that is beneath one, that one. */
  private readonly above = new Map<string, string>();

  /** `terms` are a library's. Only the techniques among them count. */
  constructor(terms: readonly OutlineTerm[]) {
    const techniques = terms.filter(one => one.group === 'technique'), under = new Map<string, string>();
    for (const one of techniques) if (!under.has(one.id)) under.set(one.id, one.under);
    const topOf = (id: string): string => {
      let at = id;
      const seen = new Set([id]);
      // One that is gone, or is no technique, is not above anything.
      for (let next = under.get(at); next !== undefined && under.has(next); next = under.get(at)) {
        if (seen.has(next)) return id;   // each under the other, so it stands by itself
        seen.add(next);
        at = next;
      }
      return at;
    };
    const tops: OutlineTerm[] = [];
    for (const one of techniques) {
      const top = topOf(one.id);
      if (top === one.id) { tops.push(one); continue; }
      this.above.set(one.id, top);
      this.beneath.set(top, [...(this.beneath.get(top) ?? []), one.id]);
    }
    this.mains = [...tops.filter(one => !one.isOutOfReach), ...tops.filter(one => one.isOutOfReach)].map(one => one.id);
  }

  /** The ids of what is beneath a main one, in the library's order. */
  partsOf(id: string): readonly string[] { return this.beneath.get(id) ?? []; }
  /** The one it is beneath. Itself when it is a main one, and for any other term. */
  mainOf(id: string): string { return this.above.get(id) ?? id; }
  /** What counts for it: itself and all that is beneath it. */
  whole(id: string): Set<string> { return new Set([...this.partsOf(id), id]); }

  /** True when both say the same of every technique, so that nothing has to be drawn again. */
  isSame(other: TechniqueOutline): boolean {
    const sameList = (one: readonly string[], two: readonly string[]) => one.length === two.length && one.every((id, at) => id === two[at]);
    return sameList(this.mains, other.mains) && this.beneath.size === other.beneath.size
      && [...this.beneath].every(([id, parts]) => sameList(parts, other.partsOf(id)));
  }

  /** The techniques that are not out of sight. Hiding a main one hides what is beneath it too. */
  static shown<Term extends OutlineTerm & Pick<LibraryTerm, 'isHidden'>>(terms: readonly Term[]): Term[] {
    const hidden = new Set<string>(terms.filter(one => one.isHidden).map(one => one.id)), outline = new TechniqueOutline(terms);
    return terms.filter(one => one.group === 'technique' && !hidden.has(one.id) && !hidden.has(outline.mainOf(one.id)));
  }

  /** Why a technique cannot be put under another, in words. Null when it can. `name` gives the name of an id. */
  problem(id: string, main: string, name: (id: string) => string): string | null {
    if (id === main) return `${name(id)} cannot be under itself.`;
    if (this.above.has(main)) return `${name(main)} is itself under ${name(this.mainOf(main))}. Put it there, or let it stand by itself.`;
    if (!this.mains.includes(main)) return `There is no technique ${main} to put it under.`;
    const count = this.partsOf(id).length;
    return count > 0 ? `${name(id)} is a main technique with ${count} beneath it, so it cannot be under another.` : null;
  }
}

/** The glossary's own, for where no library is at hand. */
export const BUILT_IN_OUTLINE = new TechniqueOutline(GLOSSARY_TERMS);
