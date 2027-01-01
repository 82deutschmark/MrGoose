/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Finds out what the markers of one attempt turned into. What was sent still has its markers; what the tools gave the
 *          agent has them filled in. So the plain text on both sides of a marker is looked for in what the agent read, and what
 *          stands between is the value. It would rather find nothing than something wrong: there has to be enough plain text on
 *          both sides, only one answer, a value that can be one, and the same value wherever that marker was used. Signs that a
 *          tool put around a value, such as the stars of bold type, are not part of it. Ported from MarkerReader.swift. It works
 *          on the bytes of UTF-8 as the Mac does, so that every limit means the same.
 * SRP/DRY check: Pass - one attempt at a time and nothing kept; going through all attempts is marker-values.ts. step-marks.ts also
 *          looks for sent texts in steps, but by their letters alone, and a value needs its signs and spaces too. The signs behind
 *          HTML's codes are site-source.ts's, and which fields an attempt has past-layout.ts's.
 */
import type { Marker, NamedText } from '../contracts';
import { withoutCodes } from '../sites/site-source';
import { MARKERS_PLACE } from './form-places';
import { fieldOf, isLastName, kindOf, markOf } from './marker-basics';
import { fieldsOf } from './past-layout';

/** One thing the agent did, as far as this file reads it. Every RunStep of core/run-steps.ts is one. */
export interface ReadStep { kind: string; /** empty for a tool */ text: string; /** what a tool gave back, if anything */ output?: string | null; }
/** The steps of one attempt, in their order. Every RunSteps is one. */
export interface ReadSteps { list: readonly ReadStep[]; }

/** How many letters have to stand on a side at least, how many on both together, and how many are looked for on one side. */
const LEAST = 8, TOGETHER = 24, WINDOW = 24;
/** How long a value can be, in bytes. The longest are names of posts. */
const LONGEST = 120;
/** More answers than this for one place is as good as none. */
const MOST_ANSWERS = 20;
/** How often the texts are gone through: each value found is plain text for its neighbours in the next round. */
const ROUNDS = 4;

/** A text as its bytes in UTF-8, one sign of the string for each byte. JavaScript looks through such a string quickly. */
type Bytes = string;

const decoder = new TextDecoder('utf-8', { fatal: true });
const PART = 8192;

function fromCodes(codes: ArrayLike<number>): Bytes {
  let made = '';
  for (let at = 0; at < codes.length; at += PART) made += String.fromCharCode(...Array.prototype.slice.call(codes, at, at + PART) as number[]);
  return made;
}
/** Null when the bytes are no whole text, as when a letter was cut in half. */
function textOf(bytes: Bytes): string | null {
  const raw = new Uint8Array(bytes.length);
  for (let at = 0; at < bytes.length; at++) raw[at] = bytes.charCodeAt(at);
  try { return decoder.decode(raw); } catch { return null; }
}

/** Digits count too. A letter beyond ASCII is several bytes, of which the first counts. */
function isLetter(byte: number): boolean { const small = byte | 32; return (small >= 97 && small <= 122) || (byte >= 48 && byte <= 57) || byte >= 0xC0; }
function lettersIn(piece: Bytes): number {
  let count = 0;
  for (let at = 0; at < piece.length; at++) if (isLetter(piece.charCodeAt(at))) count++;
  return count;
}

/** Every place where `wanted` stands in `line`, also where two of them overlap. */
function placesOf(wanted: Bytes, line: Bytes): number[] {
  const found: number[] = [];
  if (!wanted) return found;
  for (let at = line.indexOf(wanted); at >= 0; at = line.indexOf(wanted, at + 1)) found.push(at);
  return found;
}

// ── A text without its wrapping ──

const BACKSLASH = 92, AMPERSAND = 38, LESS = 60, GREATER = 62, SLASH = 47, SEMICOLON = 59, SPACE = 32, LETTER_U = 117;
const codeOf = (sign: string): number => sign.charCodeAt(0);

function isSpace(code: number): boolean {
  return (code >= 9 && code <= 13) || code === 32 || code === 0x85 || code === 0xA0 || code === 0x1680 || (code >= 0x2000 && code <= 0x200A)
    || code === 0x2028 || code === 0x2029 || code === 0x202F || code === 0x205F || code === 0x3000;
}
function isAsciiWord(code: number): boolean { const small = code | 32; return (small >= 97 && small <= 122) || (code >= 48 && code <= 57); }

/** HTML's own tags, and whether each ends a line. Only these: an address or a name can stand between < and > too. */
const TAGS = new Map<string, boolean>([
  ...['a', 'abbr', 'b', 'big', 'code', 'em', 'font', 'i', 'img', 'mark', 's', 'small', 'span', 'strong', 'sub', 'sup', 'u'].map((name): [string, boolean] => [name, false]),
  ...['blockquote', 'body', 'br', 'center', 'dd', 'div', 'dl', 'dt', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'head', 'header', 'hr', 'html', 'li', 'main', 'ol', 'p', 'pre',
    'section', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'title', 'tr', 'ul'].map((name): [string, boolean] => [name, true]),
]);

/** Where the tag that begins at `at` ends, and whether it ends a line. Null when that is no tag of HTML. */
function tagAt(text: readonly number[], at: number): { end: number; endsLine: boolean } | null {
  let next = at + 1;
  if (next < text.length && text[next] === SLASH) next++;
  const start = next;
  while (next < text.length && next - start <= 10 && isAsciiWord(text[next])) next++;
  if (next === start || next >= text.length || !(text[next] === GREATER || text[next] === SLASH || isSpace(text[next]))) return null;
  const endsLine = TAGS.get(String.fromCharCode(...text.slice(start, next)).toLowerCase());
  if (endsLine === undefined) return null;
  for (let end = next; end < Math.min(next + 1000, text.length); end++) if (text[end] === GREATER) return { end: end + 1, endsLine };
  return null;
}

/** JSON writes a line break as \n and é as \u00e9. JSON inside JSON has its backslashes doubled, so several in a row count as
 *  one. */
function withoutBackslashes(text: number[]): number[] {
  if (!text.includes(BACKSLASH)) return text;
  const found: number[] = [];
  /** The code after a "u" and where it ends. */
  const code = (at: number): { code: number; end: number } | null => {
    if (at + 4 >= text.length || text[at] !== LETTER_U) return null;
    const digits = String.fromCharCode(...text.slice(at + 1, at + 5));
    return /^[0-9a-fA-F]{4}$/.test(digits) ? { code: parseInt(digits, 16), end: at + 5 } : null;
  };
  const skip = (at: number): number => { while (at < text.length && text[at] === BACKSLASH) at++; return at; };
  let at = 0;
  while (at < text.length) {
    if (text[at] !== BACKSLASH) { found.push(text[at++]); continue; }
    const next = skip(at);
    if (next >= text.length) break;
    at = next + 1;
    switch (String.fromCodePoint(text[next])) {
      case 'n': case 'r': found.push(10); break;
      case 't': case 'b': case 'f': found.push(SPACE); break;
      case '"': case "'": case '/': found.push(text[next]); break;
      case 'u': {
        const first = code(next);
        if (!first) { found.push(BACKSLASH, LETTER_U); break; }
        at = first.end;
        if (first.code < 0xD800 || first.code > 0xDFFF) { found.push(first.code); break; }
        // An emoji is written as two of these.
        if (first.code >= 0xDC00 || first.end >= text.length || text[first.end] !== BACKSLASH) break;
        const start = skip(first.end), second = start < text.length ? code(start) : null;
        if (!second || second.code < 0xDC00 || second.code > 0xDFFF) break;
        found.push(0x10000 + ((first.code - 0xD800) << 10) + (second.code - 0xDC00));
        at = second.end;
        break;
      }
      default: found.push(BACKSLASH, text[next]);
    }
  }
  return found;
}

/** &amp; and the like as the signs they stand for. */
function withoutEntities(text: number[]): number[] {
  if (!text.includes(AMPERSAND)) return text;
  const found: number[] = [];
  let at = 0;
  while (at < text.length) {
    // A code is short, so its end is looked for close by only.
    let end = -1;
    if (text[at] === AMPERSAND) for (let next = at + 1; next < Math.min(at + 10, text.length) && end < 0; next++) if (text[next] === SEMICOLON) end = next;
    if (end < 0) { found.push(text[at++]); continue; }
    for (const sign of withoutCodes(String.fromCodePoint(...text.slice(at, end + 1)))) found.push(sign.codePointAt(0)!);
    at = end + 1;
  }
  return found;
}

function pushUtf8(line: number[], sign: number): void {
  const code = sign >= 0xD800 && sign <= 0xDFFF ? 0xFFFD : sign;
  if (code < 0x80) line.push(code);
  else if (code < 0x800) line.push(0xC0 | (code >> 6), 0x80 | (code & 0x3F));
  else if (code < 0x10000) line.push(0xE0 | (code >> 12), 0x80 | ((code >> 6) & 0x3F), 0x80 | (code & 0x3F));
  else line.push(0xF0 | (code >> 18), 0x80 | ((code >> 12) & 0x3F), 0x80 | ((code >> 6) & 0x3F), 0x80 | (code & 0x3F));
}

/** A text on one line, without what a tool wraps it in: JSON's backslashes, HTML's codes and tags, and other line breaks. */
class Plain {
  readonly line: Bytes;
  /** Where a line ended, as places in `line`, in order. */
  private readonly breaks: number[] = [];

  /** `isWrapped` for what a tool gave back. In a text somebody typed, a backslash is one. */
  constructor(text: string, isWrapped: boolean) {
    const typed = Array.from(text, sign => sign.codePointAt(0)!);
    const signs = withoutEntities(isWrapped ? withoutBackslashes(typed) : typed), line: number[] = [];
    const space = (endsLine: boolean): void => {
      if (line[line.length - 1] !== SPACE) line.push(SPACE);
      if (endsLine && this.breaks[this.breaks.length - 1] !== line.length - 1) this.breaks.push(line.length - 1);
    };
    let at = 0;
    while (at < signs.length) {
      const sign = signs[at];
      // Nearly every sign is one of these, and a run can have hundreds of thousands.
      if (sign >= 33 && sign <= 126 && sign !== LESS) { line.push(sign); at++; continue; }
      const tag = sign === LESS ? tagAt(signs, at) : null;
      if (tag) {
        if (tag.endsLine) space(true);
        at = tag.end;
        continue;
      }
      if (sign === 10 || sign === 13 || sign === 0x2028 || sign === 0x2029) space(true);
      else if (sign === 0x201C || sign === 0x201D || sign === 0x201E) line.push(codeOf('"'));
      else if (sign === 0x2018 || sign === 0x2019) line.push(codeOf("'"));
      else if (isSpace(sign)) space(false);
      else pushUtf8(line, sign);
      at++;
    }
    this.line = fromCodes(line);
  }

  /** The first end of a line from here on. */
  lineEnd(from: number): number {
    let low = 0, high = this.breaks.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.breaks[middle] < from) low = middle + 1; else high = middle;
    }
    return low < this.breaks.length ? this.breaks[low] : this.line.length;
  }
}

// ── What was sent ──

/** One or more markers with plain text on both sides. */
interface Run {
  left: Bytes;
  /** The left side is the short beginning of a text. */
  isStart: boolean;
  markers: string[];
  /** What stands between them, one less than there are markers. */
  between: Bytes[];
  right: Bytes;
}

const OPEN = 123, SHUT = 125;
const isNameByte = (byte: number): boolean => isLetter(byte) || byte === 95 || byte === 46 || byte === 45;

/** As much of the end of a piece as is looked for. It never begins in the middle of a letter. */
function endOf(piece: Bytes): Bytes {
  let at = piece.length, found = 0;
  while (at > 0 && found < WINDOW) if (isLetter(piece.charCodeAt(--at))) found++;
  return piece.slice(at);
}
function startOf(piece: Bytes): Bytes {
  let at = 0, found = 0;
  while (at < piece.length && (found < WINDOW || (piece.charCodeAt(at) & 0xC0) === 0x80)) if (isLetter(piece.charCodeAt(at++))) found++;
  return piece.slice(0, at);
}

/** One sent text, cut at the markers that are not known yet. */
class Template {
  /** One more than there are markers. The first and the last can be empty. */
  readonly pieces: Bytes[] = [''];
  readonly markers: string[] = [];

  constructor(line: Bytes, known: ReadonlyMap<string, string>) {
    let at = line.charCodeAt(0) === SPACE ? 1 : 0, from = at;
    const add = (bytes: Bytes): void => { this.pieces[this.pieces.length - 1] += bytes; };
    while (at < line.length) {
      const end = line.charCodeAt(at) === OPEN && line.charCodeAt(at + 1) === OPEN ? this.nameEnd(line, at + 2) : -1;
      if (end <= at + 2 || line.charCodeAt(end) !== SHUT || line.charCodeAt(end + 1) !== SHUT) { at++; continue; }
      add(line.slice(from, at));
      // A marker has only signs of ASCII, so its bytes are its text.
      const marker = line.slice(at, end + 2), value = known.get(marker);
      if (value !== undefined) add(new Plain(value, false).line); else {
        this.markers.push(marker);
        this.pieces.push('');
      }
      at = from = end + 2;
    }
    add(line.slice(from));
  }

  /** The first place from `at` on that is no sign of a marker's name, or -1 when the line ends before one. */
  private nameEnd(line: Bytes, at: number): number {
    while (at < line.length && isNameByte(line.charCodeAt(at))) at++;
    return at < line.length ? at : -1;
  }

  /** The text with what is known filled in, and the other markers as they are. */
  get line(): Bytes { return this.pieces[0] + this.markers.map((marker, at) => marker + this.pieces[at + 1]).join(''); }

  /** Each stretch that has enough plain text on both sides, with the markers in it. Nearly always that is one marker; in
   *  "{{a.first}} and {{b.first}}" the text between is too short to know either by itself, so they go together. */
  get runs(): Run[] {
    const runs: Run[] = [], letters = this.pieces.map(lettersIn);
    let at = 0;
    while (at < this.markers.length) {
      // "Hi {{boss.first}}," is hardly any text, but it is how a text begins. With much text after it that is enough.
      const isStart = at === 0 && letters[0] < LEAST && letters[0] >= 2;
      if (!isStart && letters[at] < LEAST) { at++; continue; }
      const left = Math.min(letters[at], WINDOW);
      let end = -1, inside = 0;
      for (let next = at + 1; next < this.pieces.length && end < 0; next++) {
        inside += letters[next];
        if (isStart ? letters[next] >= WINDOW : letters[next] >= LEAST && left + inside >= TOGETHER) end = next;
      }
      if (end < 0 || end - at > 6) { at++; continue; }
      runs.push({ left: endOf(this.pieces[at]), isStart, markers: this.markers.slice(at, end), between: this.pieces.slice(at + 1, end), right: startOf(this.pieces[end]) });
      at = end;
    }
    return runs;
  }
}

// ── Looking for it ──

/** Where the left side ends, each time it is there. */
function startsIn(run: Run, line: Bytes): number[] {
  return placesOf(run.left, line)
    .filter(place => !run.isStart || place === 0 || (!isLetter(line.charCodeAt(place - 1)) && line.charCodeAt(place - 1) < 0x80))
    .map(place => place + run.left.length);
}

/** False when the same words stand around something else in what was sent, such as one letter to two people. Then it could not be
 *  told which of them the agent read. */
function isItsOwn(run: Run, lines: readonly Bytes[]): boolean {
  const own = run.markers.map((marker, at) => marker + (run.between[at] ?? '')).join('');
  return lines.every(line => startsIn(run, line).every(from => {
    const far = line.slice(from, Math.min(from + own.length + LONGEST * run.markers.length + run.right.length, line.length));
    const to = run.right ? far.indexOf(run.right) : -1;
    return to < 0 || far.slice(0, to) === own;
  }));
}

/** Every way to fill the markers from this one on, when it begins at `from`. The right side begins at `end` at the latest. */
function solve(run: Run, number: number, from: number, taken: readonly string[], text: Plain, end: number, answers: string[][]): void {
  const next = number < run.between.length ? run.between[number] : run.right;
  // What stands between two markers can be longer than the right side, and an output can end right behind that.
  const last = Math.min(text.lineEnd(from), from + LONGEST, end, text.line.length - next.length);
  for (let to = from + 1; to <= last; to++) {
    if (next && !text.line.startsWith(next, to)) continue;
    if (answers.length > MOST_ANSWERS) return;
    const read = textOf(text.line.slice(from, to)), value = read === null ? null : bareValue(read, markOf(run.markers[number]));
    if (value === null) continue;
    const all = [...taken, value];
    if (number < run.markers.length - 1) { solve(run, number + 1, to + next.length, all, text, end, answers); continue; }
    // The agent often reads the same text more than once.
    if (!answers.some(one => one.every((part, at) => part === all[at]))) answers.push(all);
  }
}

/** The value of each marker for which every place that fits says the same. */
function answerIn(run: Run, read: readonly Plain[]): [marker: string, value: string][] {
  const answers: string[][] = [], between = run.between.reduce((sum, piece) => sum + piece.length, 0);
  for (const text of read) {
    for (const from of startsIn(run, text.line)) {
      // Where the right side is not near, there is nothing to try. Where it is, nothing beyond it is.
      const far = Math.min(from + LONGEST * run.markers.length + between + run.right.length, text.line.length);
      const last = from < far && run.right ? text.line.slice(from, far).lastIndexOf(run.right) : -1;
      if (last >= 0) solve(run, 0, from, [], text, from + last, answers);
    }
    if (answers.length > MOST_ANSWERS) return [];
  }
  return run.markers.flatMap((marker, at): [string, string][] => {
    const values = new Set(answers.map(one => one[at]));
    return values.size === 1 ? [[marker, answers[0][at]]] : [];
  });
}

// ── Whether it can be the value ──

const isWordMarker = (mark: Marker): boolean => ['handle', 'slug', 'username'].includes(fieldOf(mark) ?? '') || ['username', 'channel'].includes(kindOf(mark.variable, [mark]));
const NAME_ONLY = /^[\p{L}\p{M} '\-.]+$/u;
const STARTS_LARGE = /^(?!\p{Ll})\p{L}/u;
const ADDRESS = /^[^\s@,;:()]+@[^\s@,;:()]+\.[^\s@,;:()]*[^\s@,;:().]$/u;
const DOMAIN = /^[\p{L}\p{M}\p{N}_\-]+(?:\.[\p{L}\p{M}\p{N}_\-]+)+$/u;

/** A value without the signs a tool puts around it when it turns HTML into marked-up text, such as "**Crumb Corner**" or
 *  "# Crumb Corner". Null when what is left cannot be the value of that marker, or when it cannot be told whose a sign is. */
export function bareValue(read: string, mark: Marker): string | null {
  // One word that may have signs of its own.
  const isWord = isWordMarker(mark);
  let value = read;
  for (;;) {
    const signs = [...value], first = signs[0], last = signs[signs.length - 1];
    if (first === undefined) break;
    if ('*`~ '.includes(first)) { value = signs.slice(1).join(''); continue; }
    if ('*`~ '.includes(last)) { value = signs.slice(0, -1).join(''); continue; }
    if (first === '_' && last === '_' && signs.length > 2) {
      // "_marl_d_" can be marl_d written slanted, or that very name.
      if (isWord) return null;
      value = signs.slice(1, -1).join('');
      continue;
    }
    // A heading or an item of a list. The # of a channel is its own.
    const sign = /^(?:#+|[\-–•+]) +/.exec(value);
    if (!sign) break;
    value = value.slice(sign[0].length);
  }
  return fitsMarker(value, mark) ? value : null;
}

/** Whether this can be the value of that marker: a name looks like a name, and an address like an address. */
export function fitsMarker(value: string, mark: Marker): boolean {
  if (!value || /^\s|\s$/.test(value) || !/[\p{L}\p{N}]/u.test(value) || /[{}<>[\]"\\|*`]/.test(value)) return false;
  const words = value.split(' ').filter(Boolean), count = words.length;
  const isName = (most: number): boolean => count <= most && STARTS_LARGE.test(value) && NAME_ONLY.test(value);
  // "Anna van" is half a name, however well it fits.
  const isWhole = !/^\p{Ll}/u.test(words[count - 1] ?? '');
  switch (fieldOf(mark)) {
    case 'first': return isName(3) && isWhole;
    // "van Dyke" and "de la Cruz" begin small.
    case 'last': return count <= 4 && isWhole && isLastName(value) && NAME_ONLY.test(value);
    case 'full': return isName(6) && isWhole;
    case 'initials': return [...value].length <= 8 && /^[\p{L}\p{M}.]+$/u.test(value);
    case 'email': return ADDRESS.test(value);
    case 'domain': return DOMAIN.test(value);
    case 'handle': case 'slug': case 'username': return count === 1 && !value.includes('@');
    case 'name': return count <= 10 && !value.includes('@');
    default: return ['username', 'channel'].includes(kindOf(mark.variable, [mark])) ? count === 1 && !value.includes('@') : count <= 14;
  }
}

// ── One attempt ──

/**
 * The value of each marker for which it is certain, by marker. `sent` is everything that was sent, `steps` what the agent did with
 * it. Takes a moment for a long run, so call it where nobody waits for the screen.
 */
export function valuesIn(sent: readonly NamedText[], steps: ReadSteps): Record<string, string> {
  const found: Record<string, string> = {};
  const texts = fieldsOf({ sent: sent.filter(one => one.spot?.place !== MARKERS_PLACE), reply: '', criteria: [] }).map(field => field.text);
  if (!texts.some(text => text.includes('{{'))) return found;
  // Everything it was shown, and nothing it said: it can say a name wrongly.
  const read = steps.list.flatMap(step => step.kind === 'tool' ? step.output ?? [] : step.kind === 'said' || step.kind === 'fault' ? [] : step.text).map(text => new Plain(text, true));
  if (!read.length) return found;
  const lines = texts.map(text => new Plain(text, false).line);

  // What you filled in for yourself stands in the text as you typed it. That makes more plain text for the others.
  const known = new Map<string, string>(), doubtful = new Set<string>();
  for (const one of sent) if (one.spot?.place === MARKERS_PLACE && !one.text.includes('{{')) known.set(`{{${one.spot.field}}}`, one.text);
  // Each value found is plain text for its neighbours in the next round, so "Hello {{a}} and {{b}}" can still be solved.
  for (let round = 0; round < ROUNDS; round++) {
    const templates = lines.map(line => new Template(line, known)), filled = templates.map(template => template.line);
    const seen = new Map<string, Set<string>>();
    for (const run of templates.flatMap(template => template.runs)) {
      if (!isItsOwn(run, filled)) continue;
      for (const [marker, value] of answerIn(run, read)) seen.set(marker, (seen.get(marker) ?? new Set<string>()).add(value));
    }
    let isMore = false;
    for (const [marker, values] of seen) {
      if (doubtful.has(marker)) continue;
      // One chat has one value for a marker, so two of them mean that something was mistaken for the text.
      if (values.size !== 1) { doubtful.add(marker); continue; }
      const [value] = values;
      found[marker] = value;
      known.set(marker, value);
      isMore = true;
    }
    if (!isMore) break;
  }
  return found;
}
