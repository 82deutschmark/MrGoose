/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Makes a Micro QR code (ISO/IEC 18004, versions M1 to M4) for a few letters or digits.
 * SRP/DRY check: Pass - MicroQR.swift. The pattern only; writing it as text is squares.ts, repairing is reed-solomon.ts.
 */
import { CheckField } from './reed-solomon';
import { bitsOf, emptySquares, type Squares } from './squares';

/** Also the field of the ordinary QR code. */
export const QR_FIELD = new CheckField(256, 0x11D, 0);

interface Symbol {
  /** The number the format squares carry: it names the version and the error correction together. */
  number: number;
  version: number;
  /** M1 and M3 end their data with half a codeword, four bits. */
  dataBits: number;
  checks: number;
}

/** Smallest first, and within a size the strongest error correction first, so the first that fits is the one. */
const SYMBOLS: readonly Symbol[] = [
  { number: 0, version: 1, dataBits: 20, checks: 2 },    // M1, which only notices errors
  { number: 2, version: 2, dataBits: 32, checks: 6 },    // M2, medium
  { number: 1, version: 2, dataBits: 40, checks: 5 },    // M2, low
  { number: 4, version: 3, dataBits: 68, checks: 8 },    // M3, medium
  { number: 3, version: 3, dataBits: 84, checks: 6 },    // M3, low
  { number: 7, version: 4, dataBits: 80, checks: 14 },   // M4, quarter
  { number: 6, version: 4, dataBits: 112, checks: 10 },  // M4, medium
  { number: 5, version: 4, dataBits: 128, checks: 8 },   // M4, low
];

/** The smallest code that holds the text, without an empty edge. Null when no size does. */
export function microQr(text: string): Squares | null {
  const bytes = [...new TextEncoder().encode(text)];
  // More than any size holds.
  if (bytes.length > 35) return null;
  const mode = modeFor(bytes);
  for (const symbol of SYMBOLS) {
    const data = codewords(bytes, mode, symbol);
    if (!data) continue;
    const checks = QR_FIELD.checks(data, symbol.checks);
    return drawn([...data.flatMap(byte => bitsOf(byte, 8)).slice(0, symbol.dataBits), ...checks.flatMap(byte => bitsOf(byte, 8))], symbol);
  }
  return null;
}

// ── Text to bits ──

interface Mode {
  number: number;
  /** How many bits hold the length, or null when the version does not have this mode. */
  lengthBits(version: number): number | null;
  encoded(bytes: number[]): boolean[];
}

const SIGNS = [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:'].map(sign => sign.charCodeAt(0));
/** Each group of characters as one number. */
const grouped = (bytes: number[], size: number, base: number, digit: (byte: number) => number, bits: (length: number) => number): boolean[] => {
  const all: boolean[] = [];
  for (let start = 0; start < bytes.length; start += size) {
    const group = bytes.slice(start, start + size);
    all.push(...bitsOf(group.reduce((sum, byte) => sum * base + digit(byte), 0), bits(group.length)));
  }
  return all;
};
/** Three digits take 10 bits, two left over take 7, one takes 4. */
const DIGITS: Mode = { number: 0, lengthBits: version => version + 2, encoded: bytes => grouped(bytes, 3, 10, byte => byte - 48, length => length * 3 + 1) };
/** Two characters take 11 bits, one left over takes 6. */
const CAPITALS: Mode = {
  number: 1, lengthBits: version => (version >= 2 ? version + 1 : null), encoded: bytes => grouped(bytes, 2, 45, byte => SIGNS.indexOf(byte), length => length * 5 + 1),
};
const BYTES: Mode = { number: 2, lengthBits: version => (version >= 3 ? version + 1 : null), encoded: bytes => bytes.flatMap(byte => bitsOf(byte, 8)) };

function modeFor(bytes: number[]): Mode {
  if (bytes.every(byte => byte >= 48 && byte <= 57)) return DIGITS;
  return bytes.every(byte => SIGNS.includes(byte)) ? CAPITALS : BYTES;
}

/** The data codewords, filled up to the symbol's size, or null when the text does not fit. A half codeword is the upper four
 *  bits of its number, which is how the error correction counts it. */
function codewords(bytes: number[], mode: Mode, symbol: Symbol): number[] | null {
  const lengthBits = mode.lengthBits(symbol.version);
  if (lengthBits === null || bytes.length >= 1 << lengthBits) return null;
  const stream = [...bitsOf(mode.number, symbol.version - 1), ...bitsOf(bytes.length, lengthBits), ...mode.encoded(bytes)];
  if (stream.length > symbol.dataBits) return null;
  const fillTo = (length: number) => { while (stream.length < length) stream.push(false); };

  // The end mark is 3, 5, 7 or 9 zeros, cut short when the symbol is full. Then zeros up to a whole codeword.
  fillTo(Math.min(Math.ceil((stream.length + 2 * symbol.version + 1) / 8) * 8, symbol.dataBits));
  let filler = 0b1110_1100;
  while (stream.length + 8 <= symbol.dataBits) {
    stream.push(...bitsOf(filler, 8));
    filler ^= 0b1110_1100 ^ 0b0001_0001;
  }
  fillTo(Math.ceil(symbol.dataBits / 8) * 8);
  return Array.from({ length: stream.length / 8 }, (_, index) => stream.slice(index * 8, index * 8 + 8).reduce((sum, isOne) => sum * 2 + (isOne ? 1 : 0), 0));
}

// ── Drawing ──

const MASKS: readonly ((row: number, column: number) => boolean)[] = [
  row => row % 2 === 0,
  (row, column) => (Math.floor(row / 2) + Math.floor(column / 3)) % 2 === 0,
  (row, column) => (row * column % 2 + row * column % 3) % 2 === 0,
  (row, column) => ((row + column) % 2 + row * column % 3) % 2 === 0,
];

function drawn(stream: boolean[], symbol: Symbol): Squares {
  const size = 9 + 2 * symbol.version, base = emptySquares(size);
  // Timing: every other square along the top and left edges.
  for (let place = 8; place < size; place += 2) base[0][place] = base[place][0] = true;
  // The corner square: a dark ring, a light ring, a dark middle. Its light edge is row 7 and column 7.
  for (let row = 0; row < 7; row++) {
    for (let column = 0; column < 7; column++) base[row][column] = Math.max(Math.abs(row - 3), Math.abs(column - 3)) !== 2;
  }
  const masked = MASKS.map((mask, number) => {
    const rows = base.map(row => [...row]);
    dataPlaces(size).slice(0, stream.length).forEach(([row, column], index) => { rows[row][column] = stream[index] !== mask(row, column); });
    // Along row 8 from the left, then up column 8.
    formatBits(symbol.number << 2 | number).forEach((bit, index) => {
      if (index < 8) rows[8][index + 1] = bit; else rows[15 - index][8] = bit;
    });
    return rows;
  });
  // Of equals the last, as on the Mac.
  return masked.reduce((best, rows) => (score(rows) >= score(best) ? rows : best));
}

/** The squares that hold data, in order: two columns at a time from the right, up and then down. */
function dataPlaces(size: number): [row: number, column: number][] {
  const places: [number, number][] = [];
  for (let right = size - 1, isUp = true; right > 0; right -= 2, isUp = !isUp) {
    for (let step = 1; step < size; step++) {
      const row = isUp ? size - step : step;
      for (const column of [right, right - 1]) if (row > 8 || column > 8) places.push([row, column]);
    }
  }
  return places;
}

/** Dark squares on the right and bottom edges help a scanner see where the code ends, so more is better. The edge with fewer
 *  counts most. */
function score(rows: Squares): number {
  const right = rows.slice(1).filter(row => row.at(-1)).length, bottom = rows.at(-1)!.slice(1).filter(Boolean).length;
  return Math.min(right, bottom) * 16 + Math.max(right, bottom);
}

/** Fifteen bits: five that say the symbol and mask, ten that correct errors in them, all flipped by a fixed pattern. */
function formatBits(value: number): boolean[] {
  let rest = value << 10;
  for (let bit = 14; bit >= 10; bit--) if (rest >> bit & 1) rest ^= 0x537 << (bit - 10);
  return bitsOf((value << 10 | rest) ^ 0x4445, 15);
}
