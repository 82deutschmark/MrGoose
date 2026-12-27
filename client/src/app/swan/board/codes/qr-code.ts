/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Makes an ordinary QR code (ISO/IEC 18004, versions 1 to 40) with the lightest error correction, L, from the text's UTF-8
 *          bytes. The Mac asks its system for this pattern; Windows has none to ask.
 * SRP/DRY check: Pass - the engine's own "qr" draws the same pattern, but only in a worker, and a step of the app's own answers at
 *          once. The spec holds the two against each other. The field of numbers is the one micro-qr.ts uses.
 */
import { QR_FIELD } from './micro-qr';
import { bitsOf, emptySquares, type Squares } from './squares';

/** For versions 1 to 40 at level L. */
const CHECKS_PER_BLOCK = [
  7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
];
const BLOCKS = [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25];
const LEVEL_L = 1;

const sizeOf = (version: number): number => version * 4 + 17;
const lengthBits = (version: number): number => (version <= 9 ? 8 : 16);

/** The middles of the small squares that keep a big code straight, in both directions. */
function middles(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2, last = sizeOf(version) - 7;
  const step = version === 32 ? 26 : Math.ceil((last - 6) / (count - 1) / 2) * 2;
  return [6, ...Array.from({ length: count - 1 }, (_, index) => last - (count - 2 - index) * step)];
}

function allCodewords(version: number): number {
  const size = sizeOf(version), count = middles(version).length;
  const fixed = 3 * 64 + 2 * (size - 16) + 31 + (count ? (count * count - 3) * 25 - 2 * (count - 2) * 5 : 0) + (version >= 7 ? 36 : 0);
  return Math.floor((size * size - fixed) / 8);
}
const dataCodewords = (version: number): number => allCodewords(version) - CHECKS_PER_BLOCK[version - 1] * BLOCKS[version - 1];

/** The smallest code that holds the text, without an empty edge. Null when no size does. */
export function qrCode(text: string): Squares | null {
  const bytes = new TextEncoder().encode(text);
  const version = BLOCKS.findIndex((_, index) => bytes.length * 8 + 4 + lengthBits(index + 1) <= dataCodewords(index + 1) * 8) + 1;
  return version ? drawn(interleaved(dataFor(bytes, version), version), version) : null;
}

// ── Text to codewords ──

function dataFor(bytes: Uint8Array, version: number): number[] {
  const room = dataCodewords(version);
  // Four bits for "bytes", the length, the text, four zeros to end it: always moved by half a codeword.
  const halves = [4, ...(lengthBits(version) === 8 ? [] : [bytes.length >> 12, bytes.length >> 8 & 15]), bytes.length >> 4 & 15, bytes.length & 15];
  for (const byte of bytes) halves.push(byte >> 4, byte & 15);
  halves.push(0);
  const data = Array.from({ length: halves.length / 2 }, (_, index) => halves[2 * index] << 4 | halves[2 * index + 1]).slice(0, room);
  for (let filler = 0xEC; data.length < room; filler ^= 0xEC ^ 0x11) data.push(filler);
  return data;
}

/** Dealt out to the blocks, the last of which may hold one more, and then read across them. */
function interleaved(data: number[], version: number): number[] {
  const count = BLOCKS[version - 1], short = Math.floor(data.length / count), longFrom = count - data.length % count;
  let from = 0;
  const blocks = Array.from({ length: count }, (_, index) => data.slice(from, from += short + (index >= longFrom ? 1 : 0)));
  const checks = blocks.map(block => QR_FIELD.checks(block, CHECKS_PER_BLOCK[version - 1]));
  const across = (rows: number[][], length: number) => Array.from({ length }, (_, place) => rows.flatMap(row => row[place] ?? [])).flat();
  return [...across(blocks, short + 1), ...across(checks, CHECKS_PER_BLOCK[version - 1])];
}

// ── Drawing ──

const MASKS: readonly ((row: number, column: number) => boolean)[] = [
  (row, column) => (row + column) % 2 === 0,
  row => row % 2 === 0,
  (_, column) => column % 3 === 0,
  (row, column) => (row + column) % 3 === 0,
  (row, column) => (Math.floor(row / 2) + Math.floor(column / 3)) % 2 === 0,
  (row, column) => row * column % 2 + row * column % 3 === 0,
  (row, column) => (row * column % 2 + row * column % 3) % 2 === 0,
  (row, column) => ((row + column) % 2 + row * column % 3) % 2 === 0,
];

/** Squares that are the same in every code of a size are fixed; no text and no mask goes there. */
class Sheet {
  readonly size: number;
  readonly dark: boolean[][];
  private readonly fixed: boolean[][];

  constructor(version: number) {
    this.size = sizeOf(version);
    this.dark = emptySquares(this.size);
    this.fixed = emptySquares(this.size);
    for (let place = 0; place < this.size; place++) { this.fix(6, place, place % 2 === 0); this.fix(place, 6, place % 2 === 0); }
    const far = this.size - 4;
    for (const [row, column] of [[3, 3], [3, far], [far, 3]]) this.rings(row, column, 4, ring => ring !== 2 && ring !== 4);
    const centres = middles(version), last = centres.at(-1);
    for (const row of centres) {
      for (const column of centres) {
        const isInCorner = (row === 6 && (column === 6 || column === last)) || (row === last && column === 6);
        if (!isInCorner) this.rings(row, column, 2, ring => ring !== 1);
      }
    }
    this.format(0);
    if (version >= 7) this.version(version);
  }

  private fix(row: number, column: number, isDark: boolean): void {
    this.dark[row][column] = isDark;
    this.fixed[row][column] = true;
  }

  private rings(row: number, column: number, reach: number, isDark: (ring: number) => boolean): void {
    for (let down = -reach; down <= reach; down++) {
      for (let across = -reach; across <= reach; across++) {
        const [y, x] = [row + down, column + across];
        if (y >= 0 && y < this.size && x >= 0 && x < this.size) this.fix(y, x, isDark(Math.max(Math.abs(down), Math.abs(across))));
      }
    }
  }

  /** The level and the mask, twice, each with ten bits that repair them. */
  format(mask: number): void {
    const value = LEVEL_L << 3 | mask, { size } = this;
    // Lowest bit first.
    bitsOf((value << 10 | remainder(value << 10, 0x537, 10)) ^ 0x5412, 15).reverse().forEach((bit, index) => {
      if (index < 8) { this.fix(index < 6 ? index : index + 1, 8, bit); this.fix(8, size - 1 - index, bit); }
      else { this.fix(8, index === 8 ? 7 : 14 - index, bit); this.fix(size - 15 + index, 8, bit); }
    });
    this.fix(size - 8, 8, true);
  }

  private version(version: number): void {
    bitsOf(version << 12 | remainder(version << 12, 0x1F25, 12), 18).reverse().forEach((bit, index) => {
      const near = Math.floor(index / 3), far = this.size - 11 + index % 3;
      this.fix(near, far, bit);
      this.fix(far, near, bit);
    });
  }

  /** Two columns at a time from the right, up and then down, passing by the column with the dots. */
  place(codewords: number[]): void {
    let at = 0, isUp = true;
    for (let right = this.size - 1; right >= 1; right -= 2, isUp = !isUp) {
      if (right === 6) right = 5;
      for (let step = 0; step < this.size; step++) {
        const row = isUp ? this.size - 1 - step : step;
        for (const column of [right, right - 1]) {
          if (this.fixed[row][column]) continue;
          this.dark[row][column] = (codewords[at >> 3] >> (7 - at % 8) & 1) === 1;
          at++;
        }
      }
    }
  }

  /** Doing it twice undoes it. */
  mask(number: number): void {
    const isFlipped = MASKS[number];
    for (let row = 0; row < this.size; row++) {
      for (let column = 0; column < this.size; column++) {
        if (!this.fixed[row][column] && isFlipped(row, column)) this.dark[row][column] = !this.dark[row][column];
      }
    }
  }
}

function drawn(codewords: number[], version: number): Squares {
  const sheet = new Sheet(version);
  sheet.place(codewords);
  let best = 0, least = Infinity;
  MASKS.forEach((_, number) => {
    sheet.mask(number);
    sheet.format(number);
    const found = penalty(sheet.dark);
    if (found < least) { least = found; best = number; }
    sheet.mask(number);
  });
  sheet.mask(best);
  sheet.format(best);
  return sheet.dark;
}

function remainder(value: number, divisor: number, degree: number): number {
  let rest = value;
  for (let bit = 31 - Math.clz32(rest); bit >= degree; bit--) if (rest >> bit & 1) rest ^= divisor << (bit - degree);
  return rest;
}

/** How hard a pattern is to scan: long runs, blocks of one colour, what looks like a corner, and too much of one colour. */
function penalty(dark: boolean[][]): number {
  const size = dark.length;
  let sum = 0, count = 0;
  for (let row = 0; row < size; row++) {
    sum += linePenalty(place => dark[row][place], size) + linePenalty(place => dark[place][row], size);
    for (let column = 0; column < size; column++) {
      const isDark = dark[row][column];
      if (isDark) count++;
      if (row + 1 < size && column + 1 < size && dark[row][column + 1] === isDark && dark[row + 1][column] === isDark && dark[row + 1][column + 1] === isDark) sum += 3;
    }
  }
  return sum + Math.floor(Math.abs(count * 100 / (size * size) - 50) / 5) * 10;
}

/** The last eleven squares as bits: a corner's 1011101 with four light ones after or before it. */
const LIKE_CORNERS = new Set([0b10111010000, 0b00001011101]);

function linePenalty(isDark: (place: number) => boolean, size: number): number {
  let sum = 0, run = 0, before = false, window = 0;
  for (let place = 0; place < size; place++) {
    const now = isDark(place);
    run = place && now === before ? run + 1 : 1;
    before = now;
    if (run === 5) sum += 3; else if (run > 5) sum++;
    window = (window << 1 | (now ? 1 : 0)) & 0x7FF;
    if (place >= 10 && LIKE_CORNERS.has(window)) sum += 40;
  }
  return sum;
}
