/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Makes a Data Matrix code (ISO/IEC 16022, ECC 200), the little square on parcels.
 * SRP/DRY check: Pass - DataMatrix.swift. The pattern only; how a text becomes codewords is data-matrix-words.ts, repairing is
 *          reed-solomon.ts, writing it as text is squares.ts.
 */
import { waysToWrite } from './data-matrix-words';
import { CheckField } from './reed-solomon';
import type { Squares } from './squares';

const FIELD = new CheckField(256, 0x12D, 1);

interface Size {
  /** Squares from top to bottom and from left to right, edges included. */
  height: number; width: number;
  /** How many framed regions the code is made of, down and across. */
  down: number; across: number;
  /** Codewords that carry the text, codewords that repair damage, and how many blocks both are dealt out to. */
  data: number; check: number; blocks: number;
}

/** Smallest area first, and the square before a rectangle of the same area. */
const SIZES: readonly Size[] = ([
  // height, width, regions down, regions across, text codewords, check codewords, blocks
  [10, 10, 1, 1, 3, 5, 1], [12, 12, 1, 1, 5, 7, 1], [14, 14, 1, 1, 8, 10, 1], [16, 16, 1, 1, 12, 12, 1],
  [18, 18, 1, 1, 18, 14, 1], [20, 20, 1, 1, 22, 18, 1], [22, 22, 1, 1, 30, 20, 1], [24, 24, 1, 1, 36, 24, 1],
  [26, 26, 1, 1, 44, 28, 1], [32, 32, 2, 2, 62, 36, 1], [36, 36, 2, 2, 86, 42, 1], [40, 40, 2, 2, 114, 48, 1],
  [44, 44, 2, 2, 144, 56, 1], [48, 48, 2, 2, 174, 68, 1], [52, 52, 2, 2, 204, 84, 2], [64, 64, 4, 4, 280, 112, 2],
  [72, 72, 4, 4, 368, 144, 4], [80, 80, 4, 4, 456, 192, 4], [88, 88, 4, 4, 576, 224, 4], [96, 96, 4, 4, 696, 272, 4],
  [104, 104, 4, 4, 816, 336, 6], [120, 120, 6, 6, 1050, 408, 6], [132, 132, 6, 6, 1304, 496, 8], [144, 144, 6, 6, 1558, 620, 10],
  [8, 18, 1, 1, 5, 7, 1], [8, 32, 1, 2, 10, 11, 1], [12, 26, 1, 1, 16, 14, 1],
  [12, 36, 1, 2, 22, 18, 1], [16, 36, 1, 2, 32, 24, 1], [16, 48, 1, 2, 49, 28, 1],
] as const).map(([height, width, down, across, data, check, blocks]) => ({ height, width, down, across, data, check, blocks }))
  .sort((one, other) => one.height * one.width - other.height * other.width || Number(one.height !== one.width) - Number(other.height !== other.width));
const MOST = 1558;

/** The smallest code that holds the text, without an empty edge. Null when no size does. */
export function dataMatrix(text: string): Squares | null {
  const bytes = [...new TextEncoder().encode(text)];
  // Two digits to a codeword is the densest there is, so anything longer needs no trying.
  if (bytes.length > 2 * MOST) return null;
  const ways = waysToWrite(bytes);
  for (const size of SIZES) {
    for (const way of ways) {
      const codewords = way(size.data);
      if (codewords) return drawn(withChecks(padded(codewords, size.data), size), size);
    }
  }
  return null;
}

/** 129 ends the text. What fills the rest is scrambled, so that it makes no pattern. */
function padded(codewords: number[], count: number): number[] {
  const all = [...codewords];
  if (all.length < count) all.push(129);
  while (all.length < count) {
    const value = 129 + 149 * (all.length + 1) % 253 + 1;
    all.push(value > 254 ? value - 254 : value);
  }
  return all;
}

/** Codewords are dealt out to the blocks in turn, and the check codewords carry on where the text stopped. That matters only for
 *  144 by 144, where the last two blocks get one codeword of text fewer. */
function withChecks(data: number[], { check, blocks }: Size): number[] {
  const all = [...data, ...new Array<number>(check).fill(0)];
  for (let block = 0; block < blocks; block++) {
    const checks = FIELD.checks(data.filter((_, index) => index % blocks === block), check / blocks);
    let next = 0;
    for (let place = data.length; place < all.length; place++) if (place % blocks === block) all[place] = checks[next++];
  }
  return all;
}

// ── Codewords to squares ──

function drawn(codewords: number[], { height, width, down, across }: Size): Squares {
  const tall = height / down, wide = width / across;
  const inside = placed(codewords, height - 2 * down, width - 2 * across);
  return Array.from({ length: height }, (_row, row) => Array.from({ length: width }, (_column, column) => {
    const y = row % tall, x = column % wide;
    // Each region has a dark edge on the left and below, and a dotted one on top and on the right.
    if (x === 0 || y === tall - 1) return true;
    if (y === 0) return x % 2 === 0;
    if (x === wide - 1) return y % 2 === 1;
    return inside[row - 1 - 2 * Math.floor(row / tall)][column - 1 - 2 * Math.floor(column / wide)];
  }));
}

type Place = readonly [row: number, column: number];

/** The standard's own walk (annex F): each codeword is a small L-shaped tile, laid in diagonal sweeps, up and then down. */
function placed(codewords: number[], h: number, w: number): boolean[][] {
  const cells = Array.from({ length: h }, () => new Array<boolean | null>(w).fill(null));
  let next = 0;
  /** Eight places, highest bit first. */
  const lay = (...places: Place[]) => {
    places.forEach(([toRow, toColumn], index) => {
      let row = toRow, column = toColumn;
      // A tile over the edge comes in again on the other side, a little shifted.
      if (row < 0) { row += h; column += 4 - (h + 4) % 8; }
      if (column < 0) { row += 4 - (w + 4) % 8; column += w; }
      cells[row][column] = (codewords[next] & 0x80 >> index) !== 0;
    });
    next++;
  };
  const tile = (r: number, c: number) => lay([r - 2, c - 2], [r - 2, c - 1], [r - 1, c - 2], [r - 1, c - 1], [r - 1, c], [r, c - 2], [r, c - 1], [r, c]);
  let row = 4, column = 0;
  do {
    // Four tiles that are split over the corners.
    if (row === h && column === 0) lay([h - 1, 0], [h - 1, 1], [h - 1, 2], [0, w - 2], [0, w - 1], [1, w - 1], [2, w - 1], [3, w - 1]);
    if (row === h - 2 && column === 0 && w % 4 !== 0) lay([h - 3, 0], [h - 2, 0], [h - 1, 0], [0, w - 4], [0, w - 3], [0, w - 2], [0, w - 1], [1, w - 1]);
    if (row === h - 2 && column === 0 && w % 8 === 4) lay([h - 3, 0], [h - 2, 0], [h - 1, 0], [0, w - 2], [0, w - 1], [1, w - 1], [2, w - 1], [3, w - 1]);
    if (row === h + 4 && column === 2 && w % 8 === 0) lay([h - 1, 0], [h - 1, w - 1], [0, w - 3], [0, w - 2], [0, w - 1], [1, w - 3], [1, w - 2], [1, w - 1]);
    do {
      if (row < h && column >= 0 && cells[row][column] === null) tile(row, column);
      row -= 2; column += 2;
    } while (row >= 0 && column < w);
    row += 1; column += 3;
    do {
      if (row >= 0 && column < w && cells[row][column] === null) tile(row, column);
      row += 2; column -= 2;
    } while (row < h && column >= 0);
    row += 3; column += 1;
  } while (row < h || column < w);
  // Some sizes leave the last four squares over: dark on the diagonal, light beside it.
  if (cells[h - 1][w - 1] === null) cells[h - 1][w - 1] = cells[h - 2][w - 2] = true;
  return cells.map(line => line.map(cell => cell ?? false));
}
