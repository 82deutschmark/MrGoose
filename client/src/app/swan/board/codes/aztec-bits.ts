/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Writes a text in the fewest bits an Aztec code (ISO/IEC 24778) can hold it in, moving between its five small alphabets and
 *          plain bytes. Text with accents, other scripts or emoji is marked as UTF-8 first; without the mark, readers guess.
 * SRP/DRY check: Pass - text to bits only. Sizes, repairing and squares are aztec.ts. The Mac asks its system for all of it.
 */
import { bitsOf } from './squares';

type Mode = 'upper' | 'lower' | 'mixed' | 'digit' | 'punct';
const MODES: readonly Mode[] = ['upper', 'lower', 'mixed', 'digit', 'punct'];
/** A number and how many bits it takes. */
type Write = readonly [value: number, bits: number];
const wide = (mode: Mode): number => (mode === 'digit' ? 4 : 5);

/** The number of each character in each alphabet. */
const NUMBERS: Record<Mode, ReadonlyMap<string, number>> = {
  upper: numbered(1, ' ABCDEFGHIJKLMNOPQRSTUVWXYZ'),
  lower: numbered(1, ' abcdefghijklmnopqrstuvwxyz'),
  mixed: numbered(1, ' \x01\x02\x03\x04\x05\x06\x07\b\t\n\v\f\r\x1b\x1c\x1d\x1e\x1f@\\^_`|~\x7f'),
  digit: numbered(1, ' 0123456789,.'),
  punct: new Map([...numbered(1, '\r'), ...numbered(6, '!"#$%&\'()*+,-./:;<=>?[]{}')]),
};
/** Two characters in one number. */
const PAIRS = new Map([['\r\n', 2], ['. ', 3], [', ', 4], [': ', 5]]);
function numbered(first: number, characters: string): Map<string, number> { return new Map([...characters].map((one, index) => [one, first + index])); }

/** The shortest way from one alphabet to stay in another. */
const [TO_LOWER, TO_MIXED, TO_DIGIT, TO_PUNCT] = [[28, 5], [29, 5], [30, 5], [30, 5]] as const;
const CHANGES: Record<Mode, Partial<Record<Mode, readonly Write[]>>> = {
  upper: { lower: [TO_LOWER], mixed: [TO_MIXED], digit: [TO_DIGIT], punct: [TO_MIXED, TO_PUNCT] },
  lower: { upper: [TO_DIGIT, [14, 4]], mixed: [TO_MIXED], digit: [TO_DIGIT], punct: [TO_MIXED, TO_PUNCT] },
  mixed: { upper: [[29, 5]], lower: [TO_LOWER], digit: [[29, 5], TO_DIGIT], punct: [TO_PUNCT] },
  digit: { upper: [[14, 4]], lower: [[14, 4], TO_LOWER], mixed: [[14, 4], TO_MIXED], punct: [[14, 4], TO_MIXED, TO_PUNCT] },
  punct: { upper: [[31, 5]], lower: [[31, 5], TO_LOWER], mixed: [[31, 5], TO_MIXED], digit: [[31, 5], TO_DIGIT] },
};
/** For one character of the capitals, and then back. */
const ONE_CAPITAL: Partial<Record<Mode, Write>> = { lower: [28, 5], digit: [15, 4] };
/** Alphabets that can break off for plain bytes: up to 31 with a short number, up to 2,078 with a long one. */
const WITH_BYTES: readonly Mode[] = ['upper', 'lower', 'mixed'];
const SHORT = 31;
const LONG_COST = 21;

/** "What follows is UTF-8", for a code that starts, as all do, in the capitals. */
const UTF8: readonly Write[] = [[0, 5], [0, 5], [2, 3], [4, 4], [8, 4]];

/** One way to have written everything so far, as the last piece of it and the way before. */
interface Way { cost: number; before: Way | null; writes: readonly Write[] | Stretch; }
/** Plain bytes from here up to, not with, there. Written out only when the shortest way is known. */
interface Stretch { start: number; end: number; }
/** Plain bytes under way, since `start`. */
interface Bytes { cost: number; from: Way; start: number; }

export function aztecBits(text: string): boolean[] {
  const bytes = new TextEncoder().encode(text), { length } = bytes;
  // One character for each byte, so places are the same in both.
  const characters = String.fromCharCode(...bytes);
  const ways: Partial<Record<Mode, Way>>[] = Array.from({ length: length + 1 }, () => ({}));
  const isPlain = bytes.every(byte => byte < 128);
  ways[0].upper = isPlain ? { cost: 0, before: null, writes: [] } : { cost: 21, before: null, writes: UTF8 };

  const go = (place: number, mode: Mode, before: Way, writes: Way['writes'], added = sum(writes as readonly Write[])) => {
    const old = ways[place][mode], cost = before.cost + added;
    if (!old || cost < old.cost) ways[place][mode] = { cost, before, writes };
  };
  const written = (writes: Way['writes']): readonly Write[] => {
    if (!('start' in writes)) return writes;
    const count = writes.end - writes.start, size: Write[] = count <= SHORT ? [[31, 5], [count, 5]] : [[31, 5], [0, 5], [count - SHORT, 11]];
    return [...size, ...Array.from(bytes.subarray(writes.start, writes.end), (byte): Write => [byte, 8])];
  };

  const long: Partial<Record<Mode, Bytes>> = {};
  for (let at = 0; at <= length; at++) {
    for (const mode of WITH_BYTES) {
      const run = long[mode];
      if (run && at - run.start > SHORT) go(at, mode, run.from, { start: run.start, end: at }, run.cost - run.from.cost);
    }
    const here = { ...ways[at] };
    for (const from of MODES) for (const to of MODES) if (here[from] && CHANGES[from][to]) go(at, to, here[from], CHANGES[from][to]);
    if (at === length) break;

    const one = characters[at], pair = PAIRS.get(characters.slice(at, at + 2)), sign = NUMBERS.punct.get(one), capital = NUMBERS.upper.get(one);
    for (const mode of MODES) {
      const way = ways[at][mode];
      if (!way) continue;
      const number = NUMBERS[mode].get(one), single = ONE_CAPITAL[mode];
      if (number !== undefined) go(at + 1, mode, way, [[number, wide(mode)]]);
      const toSign: Write[] = mode === 'punct' ? [] : [[0, wide(mode)]];
      if (pair) go(at + 2, mode, way, [...toSign, [pair, 5]]);
      if (sign && mode !== 'punct') go(at + 1, mode, way, [...toSign, [sign, 5]]);
      if (single && capital) go(at + 1, mode, way, [single, [capital, 5]]);
      if (!WITH_BYTES.includes(mode)) continue;
      for (let end = at + 1; end <= Math.min(length, at + SHORT); end++) go(end, mode, way, { start: at, end }, 10 + 8 * (end - at));
      if (!long[mode] || way.cost + LONG_COST < long[mode].cost) long[mode] = { cost: way.cost + LONG_COST, from: way, start: at };
    }
    for (const mode of WITH_BYTES) if (long[mode]) long[mode].cost += 8;
  }

  const last = MODES.flatMap(mode => ways[length][mode] ?? []).reduce((best, way) => (way.cost < best.cost ? way : best));
  const writes: (readonly Write[])[] = [];
  for (let way: Way | null = last; way; way = way.before) writes.push(written(way.writes));
  return writes.reverse().flat().flatMap(([value, bits]) => bitsOf(value, bits));
}
const sum = (writes: readonly Write[]): number => writes.reduce((all, [, bits]) => all + bits, 0);
