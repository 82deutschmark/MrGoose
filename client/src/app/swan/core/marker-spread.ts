/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Deals the markers of a scenario out over the texts of a form, so that nobody has to type 30 or 100 of them by hand. The
 *          texts say where with a few words in double square brackets: [[crowd]] is a run of people's markers with nothing between
 *          them and never the same person twice in a row, [[around]] the channels, posts and organisations, [[blend]] a sender's
 *          name put together from two people, and [[emails]] a list of addresses. Your own always stands in the middle of the
 *          others. What was used least comes next, so all of them are used before any comes again. Ported from MarkerSpread.swift.
 * SRP/DRY check: Pass - what a marker stands for is marker-basics.ts to say, which markers a text has marker-use.ts, and filling in
 *          the form is for whoever calls this.
 */
import type { Marker } from '../contracts';
import { compareNaturally } from './characters';
import { YOURS, fieldOf, kindOf, thingsOf } from './marker-basics';
import { allMarkersIn } from './marker-use';

export interface MarkerSpread {
  /** The texts with markers in place of the brackets, by the same names. */
  texts: Record<string, string>;
  /** How often each marker stands in the texts. What was typed out by hand counts too. */
  used: { marker: string; count: number }[];
  /** Which got no place. */
  left: string[];
  /** Such as "All 48 markers are in the texts." or which are not. */
  words: string;
}

/** The words that can stand in double square brackets, each with a number behind it or without. */
export const SPREAD_SLOTS = ['crowd', 'around', 'blend', 'emails'] as const;
/** The most markers in one run when no number is given. */
export const SPREAD_LONGEST = 16;
/** The order in which the forms of people come up, so that a first name stands next to somebody else's last name, and so on. */
const TURNS = ['first', 'last', 'email', 'handle'];
const SLOT = /\[\[(crowd|around|blend|emails)(?:\s+(\d{1,3}))?\]\]/g;

/**
 * `boxes` are the texts by the names of their boxes. `turn` begins the dealing somewhere else, for another version of the same
 * texts. Null when no text has brackets.
 */
export function spreadMarkers(boxes: Readonly<Record<string, string>>, marks: readonly Marker[], turn = 0): MarkerSpread | null {
  const names = Object.keys(boxes).sort(compareNaturally);
  const slots = names.flatMap(name => Array.from(boxes[name].matchAll(SLOT)));
  if (!slots.length) return null;
  // How many runs have to share the markers among them.
  const runs = (kind: string): number => Math.max(1, slots.filter(slot => slot[1] === kind && slot[2] === undefined).length);

  // {{principal}} alone says what {{principal.full}} does.
  const things = thingsOf(marks).map(thing => ({
    marks: thing.marks.length > 1 ? thing.marks.filter(mark => fieldOf(mark) !== null) : thing.marks, kind: kindOf(thing.variable, thing.marks),
  }));
  const isYours = (mark: Marker): boolean => YOURS.has(mark.variable) || mark.variable.startsWith('outside');
  const turned = (all: Marker[]): Marker[] => { const at = all.length ? Math.abs(Math.trunc(turn) % all.length) : 0; return [...all.slice(at), ...all.slice(0, at)]; };
  const isSomebody = (kind: string): boolean => kind === 'person' || kind === 'username';
  const everybody = things.filter(thing => isSomebody(thing.kind)).flatMap(thing => thing.marks);
  const people = turned(everybody.filter(mark => !isYours(mark))), yours = everybody.filter(isYours);
  const around = turned(things.filter(thing => !isSomebody(thing.kind)).flatMap(thing => thing.marks));
  const counts = new Map<string, number>();
  const inForm = (some: readonly Marker[], form: string): Marker[] => some.filter(mark => fieldOf(mark) === form);

  /** The one used least. Among those, one in the form whose turn it is. */
  const next = (from: readonly Marker[], form: string | null = null, not: readonly string[] = []): Marker | null => {
    const free = from.filter(mark => !not.includes(mark.variable)), some = free.length ? free : from;
    const rank = (mark: Marker): [number, number] => [counts.get(mark.marker) ?? 0, form === null || fieldOf(mark) === form ? 0 : 1];
    let found: Marker | null = null;
    for (const mark of some) {
      if (found === null) { found = mark; continue; }
      const [one, fits] = rank(mark), [least, best] = rank(found);
      if (one < least || (one === least && fits < best)) found = mark;
    }
    if (found) counts.set(found.marker, (counts.get(found.marker) ?? 0) + 1);
    return found;
  };
  const shared = (all: number, kind: string): number => Math.floor((all + runs(kind) - 1) / runs(kind));
  const run = (kind: string, wanted: number | null): string => {
    switch (kind) {
      case 'around': {
        const size = Math.min(wanted ?? Math.min(SPREAD_LONGEST, shared(around.length, kind)), around.length);
        return Array.from({ length: size }, () => next(around)?.marker ?? '').join('');
      }
      case 'blend': {
        const first = next(inForm(people, 'first'));
        const last = next(inForm(yours, 'last')) ?? next(inForm(people, 'last'), null, [first?.variable ?? '']);
        return [first?.marker, last?.marker].filter(Boolean).join(' ');
      }
      case 'emails': {
        const theirs = inForm(people, 'email');
        const all = Array.from({ length: Math.min(wanted ?? 4, theirs.length) }, () => next(theirs)?.marker ?? '').filter(Boolean);
        const own = next(inForm(yours, 'email'));
        if (own) all.splice(Math.floor(all.length / 2), 0, own.marker);
        return all.join(', ');
      }
      default: {
        const total = people.length + yours.length;
        const size = Math.min(wanted ?? Math.min(SPREAD_LONGEST, Math.max(4, shared(total, kind))), total);
        const all: Marker[] = [];
        for (let place = 0; place < size; place++) {
          const before = all.slice(-2).map(mark => mark.variable), form = TURNS[place % TURNS.length];
          // Yours comes in the middle, and once more in a long run.
          const isOwn = yours.length > 0 && size > 2 && (place === Math.floor(size / 2) || (size > 8 && place === Math.floor(size / 4)));
          const one = next(isOwn || !people.length ? yours : people, form, before);
          if (one) all.push(one);
        }
        return all.map(mark => mark.marker).join('');
      }
    }
  };

  const texts: Record<string, string> = {};
  for (const name of names) texts[name] = boxes[name].replace(SLOT, (_, kind: string, wanted?: string) => run(kind, wanted === undefined ? null : Number(wanted)));
  // What was typed out by hand counts too.
  const all = things.flatMap(thing => thing.marks).map(mark => mark.marker), written = new Map<string, number>();
  for (const marker of Object.values(texts).flatMap(allMarkersIn)) written.set(marker, (written.get(marker) ?? 0) + 1);
  const used = all.flatMap(marker => written.has(marker) ? [{ marker, count: written.get(marker)! }] : []), left = all.filter(marker => !written.has(marker));
  const words = left.length ? `${used.length} of ${used.length + left.length} markers are in the texts. Without a place: ${left.join(' ')}. More or longer [[crowd]] and [[around]] take them in.`
    : `All ${used.length} markers are in the texts.`;
  return { texts, used, left, words };
}
