/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Which words of a brief are ordinary ones and no names, and where in a text a name does not count: inside markers, links,
 *          addresses, sites and usernames behind an @. A word that a brief also writes in small letters is an ordinary word, and so
 *          are some that are often names of people, months or firms as well. Also the edges of a whole word in any alphabet. Ported
 *          from the end of MarkerNames.swift.
 * SRP/DRY check: Pass - words only. marker-board.ts reads names from briefs with this, and marker-names.ts finds them in a text;
 *          both need it, so it stands apart from either. tools/marker-board.ts keeps its own older, private word edges.
 */

/** A place in a text, from `start` up to and not including `end`, counted as JavaScript counts. */
export interface TextRange { start: number; end: number; }

/** The signs of a word in any alphabet. JavaScript's \w and \b know only A to Z. */
export const WORD_SIGNS = '\\p{L}\\p{M}\\p{N}_';
/** Where a whole word begins and ends. "manager's" and "shop.example" are one word each, as they are on the Mac. */
export const WORD_START = `(?<![${WORD_SIGNS}]['’.]?)`;
export const WORD_END = `(?!['’.]?[${WORD_SIGNS}])`;

/** For a word that is to be found exactly as it is written. */
export function patternOf(words: string): string { return words.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&'); }
/** These words as whole words, wherever they stand. */
export function wholeWords(words: string): RegExp { return new RegExp(WORD_START + patternOf(words) + WORD_END, 'gu'); }

const CLOSED = /\{\{[^{}]*\}\}|[A-Za-z][A-Za-z0-9+.\-]*:\/\/[^\s<>"')\]]+|[\p{L}\p{M}\p{N}_.+\-]+@[\p{L}\p{M}\p{N}_\-]+(?:\.[\p{L}\p{M}\p{N}_\-]+)*|[@#\/][\p{L}\p{M}\p{N}_\-]+(?:\.[\p{L}\p{M}\p{N}_\-]+)*|[\p{L}\p{M}\p{N}_\-]+(?:\.[\p{L}\p{M}\p{N}_\-]+)+(?:\/[^\s<>"')\]]*)?/gu;

/** Markers, links, addresses, sites and usernames behind an @, from left to right. */
export function closedIn(text: string): TextRange[] {
  return Array.from(text.matchAll(CLOSED), match => ({ start: match.index, end: match.index + match[0].length }));
}

/** Words that are often names of people, months or firms as well. Those a brief uses in small letters are known from that. */
const COMMON: ReadonlySet<string> = new Set([
  'amber', 'april', 'art', 'ash', 'august', 'autumn', 'bill', 'bob', 'brook', 'buck', 'carol', 'chance', 'chase', 'chip', 'christian', 'cliff', 'crystal', 'daisy', 'dawn', 'dale', 'dean', 'drew',
  'eve', 'faith', 'forest', 'frank', 'gene', 'ginger', 'glen', 'grace', 'grant', 'guy', 'hazel', 'heath', 'holly', 'hope', 'hunter', 'iris', 'ivy', 'jade', 'jasmine', 'jay', 'jean', 'joy', 'june',
  'lance', 'lane', 'lily', 'mark', 'mason', 'max', 'may', 'melody', 'miles', 'norm', 'olive', 'page', 'pat', 'patience', 'pearl', 'penny', 'pierce', 'poppy', 'prudence', 'ray', 'reed', 'rich',
  'river', 'rob', 'robin', 'rocky', 'rose', 'ruby', 'rusty', 'sage', 'sandy', 'sky', 'stone', 'sue', 'summer', 'teddy', 'violet', 'wade', 'ward', 'will', 'winter', 'woody',
  'apex', 'beacon', 'harbor', 'harbour', 'north', 'south', 'east', 'west', 'summit', 'union', 'general', 'support', 'sales', 'team', 'studio', 'shop', 'store', 'agent', 'admin', 'user',
]);

const LETTERS = /[\p{L}\p{M}]+/gu;
const STARTS_SMALL = /^\p{Ll}/u;

/** The words that a text has in small letters, outside addresses and markers. Not the ones inside a marker: {{kim.full}} does not
 *  make "Kim" an ordinary word. */
export function ordinaryIn(text: string): Set<string> {
  const words = new Set<string>();
  const read = (part: string) => { for (const word of part.match(LETTERS) ?? []) if (STARTS_SMALL.test(word)) words.add(word); };
  let at = 0;
  for (const range of closedIn(text)) {
    if (range.start < at) continue;
    read(text.slice(at, range.start));
    at = range.end;
  }
  read(text.slice(at));
  return words;
}

/** True when every word of the name is an ordinary one. An address or a username with a digit or an underscore is no word at all. */
export function isOrdinaryName(name: string, words: ReadonlySet<string>): boolean {
  if (/[\p{N}_@.]/u.test(name)) return false;
  // One word in small letters cannot be told from any other word.
  if (!/[\p{Lu}\p{Lt}\s]/u.test(name)) return true;
  return (name.match(LETTERS) ?? []).every(word => COMMON.has(word.toLowerCase()) || words.has(word.toLowerCase()));
}

/** The same for a name that somebody found in this text. */
export function isOrdinaryIn(name: string, text: string): boolean { return isOrdinaryName(name, ordinaryIn(text)); }
