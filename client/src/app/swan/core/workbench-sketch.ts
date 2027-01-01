/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: A small sample of a text that is enough to say how much of it another text shares. Capitals, punctuation, line breaks
 *          and what cannot be seen do not count. Two texts are held against each other by their sketches, so that a thousand
 *          submissions are compared in a moment and a sketch can be kept in memory where a text cannot.
 *          Ported from TextSketch in LibrarianSeries.swift.
 * SRP/DRY check: Pass - values only. What exactly changed from one text to another is text-difference.ts, which is far too slow for
 *          comparing all with all. Which characters cannot be seen is text-units.ts.
 * Not the same as on the Mac: the numbers are made with 32 bits and not 64, because that is what JavaScript counts fast with. A
 *          sketch is only kept in memory and never written down, so the two apps need not agree on the numbers themselves.
 */
import { isUnseen } from './text-units';

/** How many marks are kept. All of them for a short text. With this many, the likeness of two long ones is out by about 0.05. */
export const MOST_MARKS = 128;
/** How many letters each mark stands for. Longer than most words, so that sharing words alone is not being alike. */
const RUN = 8;
const SPACE = 0x20, BASE = 0x01000193;

/** The smallest marks of a text, in order, each once. Two texts that share a piece share its mark, and the smallest marks of a text
 *  are as good as a random sample of its pieces. */
export type TextSketch = readonly number[];

/** Spreads the numbers evenly, so that the smallest are not all from the same sort of letters. */
function mixed(number: number): number {
  let mix = number >>> 0;
  mix = Math.imul(mix ^ (mix >>> 16), 0x85EBCA6B);
  mix = Math.imul(mix ^ (mix >>> 13), 0xC2B2AE35);
  return (mix ^ (mix >>> 16)) >>> 0;
}

export function sketchOf(text: string): TextSketch {
  const letters: number[] = [SPACE];
  for (const scalar of text.toLowerCase()) {
    const code = scalar.codePointAt(0)!;
    if (code < 0x80) {
      const isLetter = (code >= 0x61 && code <= 0x7A) || (code >= 0x30 && code <= 0x39);
      if (isLetter) letters.push(code); else if (letters.at(-1) !== SPACE) letters.push(SPACE);
    } else if (!isUnseen(scalar)) letters.push(code);
  }
  if (letters.at(-1) === SPACE) letters.pop();

  let marks: number[] = [], limit = 0xFFFFFFFF;
  /** Leaves the smallest ones, each once. */
  const squeeze = () => {
    marks.sort((one, two) => one - two);
    const kept: number[] = [];
    for (const mark of marks) if (kept.length < MOST_MARKS && kept.at(-1) !== mark) kept.push(mark);
    marks = kept;
    if (kept.length === MOST_MARKS) limit = kept[MOST_MARKS - 1];
  };
  // One number for every eight letters in a row, made from the number before it, so each letter is looked at twice only.
  let last = 1, number = 0;
  for (let count = 0; count < RUN; count++) last = Math.imul(last, BASE);
  letters.forEach((letter, at) => {
    number = (Math.imul(number, BASE) + letter) | 0;
    if (at >= RUN) number = (number - Math.imul(letters[at - RUN], last)) | 0;
    // A text shorter than that is one piece.
    if (at < RUN - 1 && at !== letters.length - 1) return;
    const mark = mixed(number);
    if (mark <= limit) marks.push(mark);
    if (marks.length >= MOST_MARKS * 4) squeeze();
  });
  squeeze();
  return marks;
}

/** How much of both texts together stands in both, from 0 to 1. A third of a text rewritten makes about a half. */
export function likeness(one: TextSketch, two: TextSketch): number {
  let left = 0, right = 0, seen = 0, shared = 0;
  // Beyond the smallest ones a sketch knows nothing of its text, so no more of the two together are looked at.
  while (seen < MOST_MARKS && (left < one.length || right < two.length)) {
    if (right === two.length || (left < one.length && one[left] < two[right])) left++;
    else if (left === one.length || two[right] < one[left]) right++;
    else { left++; right++; shared++; }
    seen++;
  }
  return seen === 0 ? 0 : shared / seen;
}
