/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Which challenges are sealed for assistants, and what stands in an answer in place of their words. A challenge is sealed
 *          when its short name or its name has "hazard" in it, or when the owner put its short name in the list of the settings. A
 *          second setting lets assistants work there with codes, dates and results and no text. A third names single scenarios
 *          whose text OpenCode alone may read, for an owner whose own model works on them there, and a fourth does the same for
 *          Claude Code, for a scenario the owner works on with it by name. Gives every sealed thing a neutral label that is the
 *          same after every start, takes known sealed names and marked-off texts out of an answer, and finds the few codes nearest
 *          to a misspelled one, so that no error message has to list everything. Reads the settings it is handed; writes nothing.
 *          Ported from Seal.swift.
 * SRP/DRY check: Pass - values and text work only. Which names are sealed right now is gathered by whoever answers assistants;
 *          fences are written by fenced in markup.ts; this only finds them. Where the settings are kept is not known here.
 */
import type { SealName, SealSettings } from '../contracts';
import { charactersOf, compareExactly } from './characters';

/** The settings' names on the Mac. The list holds short names of challenges. */
export const SEAL_KEYS = { list: 'sealedChallenges', open: 'sealedOpenToAssistants', free: 'sealedFreeForOpenCode', freeClaude: 'sealedFreeForClaude' } as const;
/** Nothing sealed by hand, nothing open, no scenario free for anybody. */
export const SEAL_AT_START: SealSettings = { open: false, listed: [], free: '', freeClaude: '' };

/** What a tool says in place of its answer when a sealed challenge is not open to assistants. */
export const CLOSED = "This challenge is sealed for assistants. The user can open it in the app's Assistants settings.";
/** The same for one item of the Library. */
export const CLOSED_ITEM = "This item is of a sealed challenge, and that is sealed for assistants. The user can open it in the app's Assistants settings.";
/** Filing stays the owner's and their own model's there, whatever the switch says. */
export const NO_FILING = 'Nothing was filed. Items of a sealed challenge are not filed by assistants.';

/** True when the owner lets assistants see codes, dates and results of sealed challenges. Off unless it was turned on. */
export function isOpen(settings: SealSettings): boolean { return settings.open === true; }

/** The short names the owner sealed by hand, without capitals. */
export function listed(settings: SealSettings): Set<string> { return new Set(settings.listed.map(slug => slug.toLowerCase())); }

/** The scenarios of sealed challenges named in one line, each as "challenge/code", without capitals. The line has spaces, commas
 *  or line ends between them. Empty unless the owner wrote some. */
export function freeIn(line: string): Set<string> { return new Set(line.toLowerCase().split(/[ ,\r\n\u2028\u2029\u0085\v\f]+/).filter(one => one.includes('/'))); }

/**
 * The scenarios one assistant may read in full, by the name it goes by in the app: OpenCode's list for OpenCode, Claude Code's for
 * Claude Code, nothing for anybody else, the tools from a shell included. Two lists on purpose: what the owner opens to a model
 * of their own is not open to Claude by that, and the other way round.
 */
export function freeFor(asker: string | null | undefined, settings: SealSettings): Set<string> {
  const name = asker?.toLowerCase() ?? '';
  if (name.includes('opencode')) return freeIn(settings.free);
  if (name.includes('claude code')) return freeIn(settings.freeClaude);
  return new Set();
}

/** True for a challenge that assistants must not read. Either of the two may be missing. `sealed`: the owner's list, as `listed` gives it. */
export function isSealed(slug: string | null | undefined, name: string | null | undefined, sealed: ReadonlySet<string>): boolean {
  const short = slug?.toLowerCase() ?? '', long = name?.toLowerCase() ?? '';
  return short.includes('hazard') || long.includes('hazard') || (short !== '' && sealed.has(short));
}

// ── Labels ──

const encoder = new TextEncoder();

/** A number from 1000 to 9999 that is the same for the same key on every computer and after every start. It is FNV-1a, a short
 *  public recipe that needs no table to be kept. Two keys can get the same number; a label only has to say nothing, not to be the
 *  only one. */
export function numberOf(key: string): number {
  let hash = 2_166_136_261;
  for (const byte of encoder.encode(key.toLowerCase())) hash = Math.imul(hash ^ byte, 16_777_619) >>> 0;
  return hash % 9000 + 1000;
}

/** What stands in place of a sealed name, such as "sparkles 4312". */
export function labelFor(key: string): string { return `sparkles ${numberOf(key)}`; }

/** What stands in place of a sealed text. */
export function shut(text: string): string { return `[sealed text, ${charactersOf(text).length} characters]`; }

// ── Taking names out ──

/** A code of the Arena's own kind, which says nothing: letters and digits without a space, with a digit among them, such as
 *  "WB1S3" or "T1", or one of the long ids made of digits, the letters a to f and dashes. */
export function isCode(text: string): boolean {
  return /^[A-Za-z0-9]*[0-9][A-Za-z0-9]*$/.test(text) || /^[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4,12}){1,4}$/.test(text);
}

/** One sealed name with what is said in its place. Null for what may stay or cannot be told apart from ordinary words: codes,
 *  numbers, and anything under four letters. */
export function sealName(text: string, label: string): SealName | null {
  const name = text.trim();
  return (name.match(/\p{L}/gu)?.length ?? 0) >= 4 && !isCode(name) ? { text: name, label } : null;
}

const isWord = (sign: string | undefined): boolean => sign !== undefined && /[\p{L}\p{N}]/u.test(sign);
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The text with every one of these names replaced by its label, whatever the capitals, the longest first, so that a title goes
 * before a word of it does. Only whole words: a short word is not found inside a longer one. Everything is looked for in the text
 * as it came, so a label that was put in is never changed again.
 */
export function replaceNames(text: string, names: SealName[]): string {
  if (!names.length || !text) return text;
  const once = [...new Map(names.map(name => [`${name.text}\n${name.label}`, name])).values()];
  const length = new Map(once.map(name => [name, charactersOf(name.text).length]));
  once.sort((one, other) => length.get(other)! - length.get(one)! || compareExactly(other.text, one.text));
  const hits: { from: number; to: number; label: string }[] = [];
  for (const name of once) {
    for (const hit of text.matchAll(new RegExp(escaped(name.text), 'giu'))) {
      const from = hit.index ?? 0, to = from + hit[0].length;
      // No letter or digit stands right before or right after it.
      if (isWord(Array.from(text.slice(Math.max(0, from - 2), from)).at(-1)) || isWord(Array.from(text.slice(to, to + 2))[0])) continue;
      if (!hits.some(other => from < other.to && other.from < to)) hits.push({ from, to, label: name.label });
    }
  }
  if (!hits.length) return text;
  let made = '', at = 0;
  for (const hit of hits.sort((one, other) => one.from - other.from)) {
    made += text.slice(at, hit.from) + hit.label;
    at = hit.to;
  }
  return made + text.slice(at);
}

// ── Taking texts out ──

const trimmed = (line: string): string => line.replace(/^[\p{Zs}\t]+|[\p{Zs}\t]+$/gu, '');

/**
 * The answer with every marked-off text taken out: what stands in a fence, as fenced in markup.ts writes it, and what stands
 * between BEGIN and END lines of handed-over material. In its place is said how long it was. A fence that is never closed is taken
 * out to the end, because what follows it cannot be told from the text.
 */
export function withoutTexts(answer: string): string {
  const lines = answer.split('\n'), kept: string[] = [];
  for (let at = 0; at < lines.length;) {
    const line = trimmed(lines[at]), mark = line[0], material = /^BEGIN (MATERIAL-[A-Za-z0-9]+)$/.exec(line);
    let isLast: ((later: string) => boolean) | null = null;
    if (mark === '`' || mark === '~') {
      const length = line.length - line.replace(mark === '`' ? /^`+/ : /^~+/, '').length;
      // It ends at a line of nothing but the same marks, at least as many. A fence is made longer than any row of marks inside,
      // so the first such line is the end.
      if (length >= 3) isLast = later => later.length >= length && [...later].every(sign => sign === mark);
    } else if (material) isLast = later => later === `END ${material[1]}`;
    if (!isLast) {
      kept.push(lines[at++]);
      continue;
    }
    let end = at + 1;
    while (end < lines.length && !isLast(trimmed(lines[end]))) end++;
    kept.push(shut(lines.slice(at + 1, end).join('\n')));
    at = end + 1;
  }
  return kept.join('\n');
}

// ── Errors without lists ──

/** How many letters have to be changed, added or taken away to make one of the other. */
function distance(one: string[], two: string[]): number {
  if (!one.length || !two.length) return Math.max(one.length, two.length);
  const row = Array.from({ length: two.length + 1 }, (_, at) => at);
  one.forEach((letter, at) => {
    let before = row[0];
    row[0] = at + 1;
    two.forEach((other, next) => {
      const above = row[next + 1];
      row[next + 1] = letter === other ? before : Math.min(before, above, row[next]) + 1;
      before = above;
    });
  });
  return row[two.length];
}

/** At most `most` of these codes that are nearest to what was said: those that begin the same way first, then those a few letters
 *  apart. Empty when nothing is near, and then the error says only that it was not found. */
export function near(said: string, codes: string[], most = 3): string[] {
  const wanted = charactersOf(said.toLowerCase());
  if (!wanted.length) return [];
  const seen = new Set<string>(), scored: { code: string; start: number; apart: number }[] = [];
  for (const code of codes) {
    if (seen.has(code.toLowerCase())) continue;
    seen.add(code.toLowerCase());
    const other = charactersOf(code.toLowerCase());
    let start = 0;
    while (start < wanted.length && start < other.length && wanted[start] === other[start]) start++;
    const apart = distance(wanted, other);
    // Two letters the same at the start, or no more than a third of it different.
    if (start >= 2 || apart <= Math.max(2, Math.trunc(Math.max(wanted.length, other.length) / 3))) scored.push({ code, start, apart });
  }
  return scored.sort((one, other) => other.start - one.start || one.apart - other.apart || compareExactly(one.code, other.code)).slice(0, most).map(one => one.code);
}

/** How to say them at the end of an error. Empty when there are none. */
export function nearWords(said: string, codes: string[], most = 3): string {
  const found = near(said, codes, most);
  return found.length ? ` Close to it: ${found.join(', ')}.` : '';
}

/** A list that stops after `most`, with how many more there are. For names that say nothing, such as those of models. */
export function some(names: string[], most = 8, separator = ', '): string {
  if (!names.length) return 'none';
  return names.slice(0, most).join(separator) + (names.length > most ? ` and ${names.length - most} more` : '');
}

/** The Mac's names for the same rules: Seal.isSealed, Seal.label(for:), Seal.replace(in:names:) and so on. */
export const Seal = {
  closed: CLOSED, closedItem: CLOSED_ITEM, noFiling: NO_FILING,
  isOpen, listed, free: freeIn, freeFor, isSealed, number: numberOf, label: labelFor, shut, name: sealName, isCode,
  replace: replaceNames, withoutTexts, near, nearWords, some,
} as const;
