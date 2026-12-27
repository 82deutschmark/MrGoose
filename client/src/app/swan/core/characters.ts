/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Counting and comparing text the way Swan Singer does: by what a person sees as one character, by UTF-8 bytes, and by
 *          the letters and digits of a name alone. Used by the other files of core/.
 * SRP/DRY check: Pass - small helpers without state. JavaScript's === already compares exactly, so no helper is needed for that.
 */

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });
const encoder = new TextEncoder();

/** What a person sees as one character each, so an emoji of several parts is one. */
export function charactersOf(text: string): string[] {
  return Array.from(graphemes.segment(text), part => part.segment);
}

/** True when the text has at least this many characters. Stops counting there. */
export function hasCharacters(text: string, least: number): boolean {
  if (text.length < least) return false;
  let count = 0;
  for (const _ of graphemes.segment(text)) if (++count >= least) return true;
  return count >= least;
}

/** The first characters of a text, never half an emoji. */
export function firstCharacters(text: string, most: number): string {
  if (text.length <= most) return text;
  let count = 0;
  for (const part of graphemes.segment(text)) if (++count > most) return text.slice(0, part.index);
  return text;
}

export function utf8Length(text: string): number { return encoder.encode(text).length; }

/** The longest by bytes, the first of several as long. */
export function longestOf<Item>(items: Item[], textOf: (item: Item) => string): Item | null {
  let best: Item | null = null, most = -1;
  for (const item of items) {
    const length = utf8Length(textOf(item));
    if (length > most) { best = item; most = length; }
  }
  return best;
}

/** Letters and digits in small letters. For names whose capitals, spaces and signs do not count. */
export function plainName(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/[^\p{Alphabetic}\p{M}\p{N}]+/gu, '');
}

/** For names copied almost right: capitals and runs of spaces do not count. */
export function foldedName(text: string): string {
  return text.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean).join(' ');
}

/** As a file manager sorts names: numbers by their value, capitals beside small letters. */
const natural = new Intl.Collator(undefined, { numeric: true });
export function compareNaturally(one: string, other: string): number { return natural.compare(one, other); }

/** By code units, the same on every computer. */
export function compareExactly(one: string, other: string): number { return one < other ? -1 : one > other ? 1 : 0; }
