/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The literal names in a text that a marker of the scenario stands for: where a brief ties "Dana Brook" to
 *          {{principal.full}}, or that is what it always turns into, this says so. Only for a hint and for showing briefs; it
 *          changes nothing. A name from the brief counts most of all where names are drawn, since nobody of that name is there in
 *          the next chat. Values that were drawn in some chat do not count: they could be anybody. Whole words only, the longest
 *          first, never inside a marker, an address or a link, and never a name that is also an ordinary word. Also gives a text
 *          with the markers in place of the names, and one in parts, to show each marker behind its name. Ported from
 *          MarkerNames.swift.
 * SRP/DRY check: Pass - which markers always have the same value is marker-fact.ts, which names a brief ties to a marker
 *          marker-board.ts, ordinary words and closed places marker-words.ts. Whether the Arena takes a text is for the form's
 *          check to say, so `offers` asks whoever calls it.
 */
import type { Marker } from '../contracts';
import type { MarkerFact } from './marker-fact';
import { fieldOf, formRank, kindOf } from './marker-basics';
import { type TextRange, closedIn, isOrdinaryName, ordinaryIn } from './marker-words';

/** A literal name and the one marker it stands for. */
export interface MarkerName { text: string; marker: Marker; }
/** Where a name stands in a text. */
export interface FoundName extends TextRange { name: MarkerName; }
/** A piece of a text that ends with a name, and the marker of that name. The last piece has none. */
export interface NamePiece { text: string; marker: string | null; }

const compare = (one: string, other: string): number => one < other ? -1 : one > other ? 1 : 0;
const lengthOf = (text: string): number => [...text].length;
const overlaps = (one: TextRange, other: TextRange): boolean => one.start < other.end && other.start < one.end;
const IS_PART = /[\p{L}\p{M}\p{N}_]/u;

function isUsername(name: MarkerName): boolean {
  return ['handle', 'slug', 'username'].includes(fieldOf(name.marker) ?? '') || ['username', 'channel'].includes(kindOf(name.marker.variable, [name.marker]));
}

/** A name is whole when no letter, digit or underscore joins it. "Dana-Lee" is another name than "Dana", but a dash can also only
 *  follow a name. */
function isWhole(range: TextRange, text: string): boolean {
  const joins = (sign: string | undefined, next: string | undefined): boolean =>
    sign !== undefined && (IS_PART.test(sign) || (sign === '-' && next !== undefined && IS_PART.test(next)));
  const before = [...text.slice(Math.max(0, range.start - 4), range.start)].slice(-2), after = [...text.slice(range.end, range.end + 4)].slice(0, 2);
  return !joins(before.at(-1), before.length > 1 ? before[0] : undefined) && !joins(after[0], after.length > 1 ? after[1] : undefined);
}

/** A name needs no other marker when the brief has one of the same person or thing right behind it, as in
 *  "Dana Brook ({{principal.full}})", or when it is what a list says of that marker, as in "{{org.name}}: Crumb Corner". */
function isExplained(one: FoundName, text: string): boolean {
  const starts = ['}}', '.'].map(end => `{{${one.name.marker.variable}${end}`);
  const after = [...text.slice(one.end, one.end + 170)].slice(0, 80).join('').replace(/^[ (\[]+/, '');
  if (starts.some(start => after.startsWith(start))) return true;
  const line = text.slice(text.lastIndexOf('\n', one.start - 1) + 1, one.start).replace(/^[ •*\-–]+/, '');
  return line.startsWith('{{') && starts.some(start => line.includes(start));
}

export class MarkerNames {
  /** `names`: longest first. Each stands for one marker only. Made with `MarkerNames.of`. */
  constructor(readonly names: readonly MarkerName[]) {}

  /** `facts` are the scenario's, `ties` the names its briefs give for each marker, and `briefs` what it and its world say, by which
   *  ordinary words are known. */
  static of(facts: readonly MarkerFact[], ties: Readonly<Record<string, readonly string[]>> = {}, briefs: readonly string[] = []): MarkerNames {
    const ordinary = new Set<string>();
    for (const brief of briefs) for (const word of ordinaryIn(brief)) ordinary.add(word);
    const found = new Map<string, Marker[]>();
    for (const fact of facts) {
      // A name of your own is whatever you set, so none is left out for that.
      if (fact.nature === 'yours' || fieldOf(fact.marker) === 'initials') continue;
      const value = fact.value, tied = Object.hasOwn(ties, fact.id) ? ties[fact.id] : [];
      for (const name of new Set([...(value === null ? [] : [value]), ...tied])) {
        if (lengthOf(name) < 3 || isOrdinaryName(name, ordinary)) continue;
        const markers = found.get(name);
        if (markers) markers.push(fact.marker); else found.set(name, [fact.marker]);
      }
    }
    // By itself last: what that turns into is said nowhere.
    const rank = (marker: Marker): number => { const field = fieldOf(marker); return field === null ? Infinity : formRank(field); };
    const names: MarkerName[] = [];
    for (const [text, markers] of found) {
      // The same name for two people or things could mean either.
      if (new Set(markers.map(marker => marker.variable)).size !== 1) continue;
      const marker = markers.reduce((best, one) => rank(one) < rank(best) || (rank(one) === rank(best) && one.marker < best.marker) ? one : best);
      names.push({ text, marker });
    }
    return new MarkerNames(names.sort((one, other) => lengthOf(other.text) - lengthOf(one.text) || compare(one.text, other.text)));
  }

  /** Only the names of these markers, for a scenario that has not all of its world's. */
  only(markers: ReadonlySet<string>): MarkerNames { return new MarkerNames(this.names.filter(name => markers.has(name.marker.marker))); }

  /** Every such name in a text, from left to right. */
  find(text: string): FoundName[] {
    if (!this.names.length) return [];
    const closed = closedIn(text), found: FoundName[] = [];
    let ordinary: Set<string> | null = null;
    for (const name of this.names) {
      for (let start = text.indexOf(name.text); start >= 0; start = text.indexOf(name.text, start + name.text.length)) {
        const range: TextRange = { start, end: start + name.text.length };
        if (!isWhole(range, text) || found.some(one => overlaps(one, range))) continue;
        // An address is found only as a whole, and a username also behind its @.
        const around = closed.find(one => overlaps(one, range));
        if (around && (around.start !== range.start || around.end !== range.end)
          && !(isUsername(name) && '@#'.includes(text[around.start]) && around.start + 1 === range.start && around.end === range.end)) continue;
        if (isOrdinaryName(name.text, ordinary ??= ordinaryIn(text))) break;
        found.push({ ...range, name });
      }
    }
    return found.sort((one, other) => one.start - other.start);
  }

  // ── The same text with markers ──

  /** The text cut behind every name, to show the marker there. All pieces together are the text itself. */
  pieces(text: string): NamePiece[] {
    const pieces: NamePiece[] = [];
    let at = 0;
    for (const one of this.find(text)) {
      if (isExplained(one, text)) continue;
      pieces.push({ text: text.slice(at, one.end), marker: one.name.marker.marker });
      at = one.end;
    }
    return at < text.length ? [...pieces, { text: text.slice(at), marker: null }] : pieces;
  }

  /** The text with each marker in brackets behind its name, for whoever sees only plain text. */
  explained(text: string): string { return this.pieces(text).map(piece => piece.text + (piece.marker === null ? '' : ` (${piece.marker})`)).join(''); }

  /** The text with the marker in place of every name but those in `leaving`. */
  replaced(text: string, leaving: ReadonlySet<string> = new Set()): string {
    return this.rewritten(text, name => leaving.has(name.text) ? name.text : name.marker.marker);
  }

  /** The names in a text that a marker can take the place of, in the order they first come. Some boxes take a plain address and no
   *  marker: `isFine` says of a text with some of them swapped whether it is no worse than before. Names in `leaving` stay. */
  offers(text: string, leaving: ReadonlySet<string> = new Set(), isFine: (text: string) => boolean = () => true): MarkerName[] {
    const there: MarkerName[] = [];
    for (const one of this.find(text)) if (!there.includes(one.name)) there.push(one.name);
    const left = new Set(there.map(name => name.text)), offered: MarkerName[] = [];
    // One after the other, because each can be fine by itself and all together too long.
    for (const name of there) {
      if (leaving.has(name.text)) continue;
      left.delete(name.text);
      if (isFine(this.replaced(text, left))) offered.push(name); else left.add(name.text);
    }
    return offered;
  }

  /** For a model that is to write about a world: people only by their markers, and everything else with its marker behind it. */
  forModel(text: string): string {
    return this.rewritten(text, (name, explained) => kindOf(name.marker.variable, [name.marker]) === 'person' ? name.marker.marker
      : explained ? name.text : `${name.text} (${name.marker.marker})`);
  }

  private rewritten(text: string, words: (name: MarkerName, isExplained: boolean) => string): string {
    let made = '', at = 0;
    for (const one of this.find(text)) {
      made += text.slice(at, one.start) + words(one.name, isExplained(one, text));
      at = one.end;
    }
    return made + text.slice(at);
  }
}
