/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Makes an Aztec code (ISO/IEC 24778), the one on train tickets with a bull's-eye in the middle: the small kind with one to
 *          four layers, and the full kind up to 32. At least 23 % of it repairs damage. The Mac asks its system for this
 *          pattern; Windows has none to ask.
 * SRP/DRY check: Pass - sizes, repairing and squares. How a text becomes bits is aztec-bits.ts.
 */
import { aztecBits } from './aztec-bits';
import { CheckField } from './reed-solomon';
import { bitsOf, emptySquares, type Squares } from './squares';

/** By the number of bits in a codeword. Four is for the ring that says how big the code is. */
const POLYNOMIALS = { 4: 0x13, 6: 0x43, 8: 0x12D, 10: 0x409, 12: 0x1069 } as const;
type WordBits = keyof typeof POLYNOMIALS;
const fields = new Map<WordBits, CheckField>();
function fieldOf(bits: WordBits): CheckField {
  const field = fields.get(bits) ?? new CheckField(1 << bits, POLYNOMIALS[bits], 1);
  fields.set(bits, field);
  return field;
}

interface Size { layers: number; isSmall: boolean; }
/** Smallest first. The full kind with fewer than four layers holds less than the small kind as big. */
const SIZES: readonly Size[] = [
  ...[1, 2, 3, 4].map(layers => ({ layers, isSmall: true })), ...Array.from({ length: 29 }, (_, index) => ({ layers: index + 4, isSmall: false })),
];
const wordBitsOf = ({ layers }: Size): WordBits => (layers <= 2 ? 6 : layers <= 8 ? 8 : layers <= 22 ? 10 : 12);
const allBitsOf = ({ layers, isSmall }: Size): number => ((isSmall ? 88 : 112) + 16 * layers) * layers;
const LEAST_CHECKS = 0.23;
/** Four bits for a digit is the densest there is, and no size holds more than 19,968 bits. */
const MOST_BYTES = 4992;

/** The smallest code that holds the text, without an empty edge. Null when no size does. */
export function aztec(text: string): Squares | null {
  if (new TextEncoder().encode(text).length > MOST_BYTES) return null;
  const bits = aztecBits(text), stuffed = new Map<WordBits, number[]>();
  for (const size of SIZES) {
    const wordBits = wordBitsOf(size), all = Math.floor(allBitsOf(size) / wordBits);
    const words = stuffed.get(wordBits) ?? wordsOf(bits, wordBits);
    stuffed.set(wordBits, words);
    // The small kind has only six bits to say how many codewords are text.
    if (words.length + Math.ceil(all * LEAST_CHECKS) + 3 > all || (size.isSmall && words.length > 64)) continue;
    const spare = new Array<boolean>(allBitsOf(size) % wordBits).fill(false);
    const checked = [...words, ...fieldOf(wordBits).checks(words, all - words.length)];
    return drawn([...spare, ...checked.flatMap(word => bitsOf(word, wordBits))], sizeRing(size, words.length), size);
  }
  return null;
}

/** No codeword may be all light or all dark. One that would be gets a bit of the other kind at its end. */
function wordsOf(bits: boolean[], wordBits: number): number[] {
  const words: number[] = [], full = (1 << wordBits) - 2;
  for (let at = 0; at < bits.length;) {
    let word = 0;
    for (let place = at; place < at + wordBits; place++) word = word << 1 | (bits[place] ?? true ? 1 : 0);
    const front = word & full, isEven = front === full || front === 0;
    words.push(front === full ? front : front === 0 ? 1 : word);
    at += isEven ? wordBits - 1 : wordBits;
  }
  return words;
}

/** Layers and codewords of text, as the ring around the bull's-eye says them. */
function sizeRing({ layers, isSmall }: Size, words: number): boolean[] {
  const bits = isSmall ? [...bitsOf(layers - 1, 2), ...bitsOf(words - 1, 6)] : [...bitsOf(layers - 1, 5), ...bitsOf(words - 1, 11)];
  const data = Array.from({ length: bits.length / 4 }, (_, index) => bits.slice(4 * index, 4 * index + 4).reduce((sum, bit) => sum * 2 + (bit ? 1 : 0), 0));
  return [...data, ...fieldOf(4).checks(data, isSmall ? 5 : 6)].flatMap(word => bitsOf(word, 4));
}

// ── Drawing ──

function drawn(bits: boolean[], ring: boolean[], { layers, isSmall }: Size): Squares {
  const inner = (isSmall ? 11 : 14) + 4 * layers, half = Math.floor(inner / 2);
  // The full kind has a dotted line through the middle and every 16 squares, which the text passes over.
  const size = isSmall ? inner : inner + 1 + 2 * Math.floor((half - 1) / 15), middle = Math.floor(size / 2);
  const dark = emptySquares(size);
  const place = (index: number): number => {
    if (isSmall) return index;
    const away = index < half ? half - 1 - index : index - half, moved = away + Math.floor(away / 15) + 1;
    return index < half ? middle - moved : middle + moved;
  };

  // Each layer is two squares thick and goes round: down the left, along the bottom, up the right, back along the top.
  let next = 0;
  for (let layer = 0; layer < layers; layer++) {
    const length = 4 * (layers - layer) + (isSmall ? 9 : 12), near = 2 * layer, far = inner - 1 - near;
    const sides: ((along: number, deep: number) => [row: number, column: number])[] = [
      (along, deep) => [near + along, near + deep], (along, deep) => [far - deep, near + along],
      (along, deep) => [far - along, far - deep], (along, deep) => [near + deep, far - along],
    ];
    for (const side of sides) {
      for (let along = 0; along < length; along++) {
        for (const deep of [0, 1]) {
          const [row, column] = side(along, deep);
          dark[place(row)][place(column)] = bits[next++];
        }
      }
    }
  }

  if (!isSmall) {
    for (let away = 0; away <= middle; away += 16) {
      for (let along = middle % 2; along < size; along += 2) {
        for (const line of [middle - away, middle + away]) dark[line][along] = dark[along][line] = true;
      }
    }
  }
  const reach = isSmall ? 5 : 7, side = ring.length / 4;
  for (let index = 0; index < side; index++) {
    // The full kind's ring makes room for the dotted lines.
    const along = middle - reach + 2 + index + (isSmall ? 0 : Math.floor(index / 5));
    dark[middle - reach][along] = ring[index];
    dark[along][middle + reach] = ring[side + index];
    dark[middle + reach][along] = ring[3 * side - 1 - index];
    dark[along][middle - reach] = ring[4 * side - 1 - index];
  }
  for (let row = -reach + 1; row < reach; row++) {
    for (let column = -reach + 1; column < reach; column++) dark[middle + row][middle + column] = Math.max(Math.abs(row), Math.abs(column)) % 2 === 0;
  }
  // Three corners of the ring have marks, each another, so a reader knows which way is up.
  for (const [row, column] of [[-reach, -reach], [-reach, 1 - reach], [1 - reach, -reach], [-reach, reach], [1 - reach, reach], [reach - 1, reach]]) {
    dark[middle + row][middle + column] = true;
  }
  return dark;
}
