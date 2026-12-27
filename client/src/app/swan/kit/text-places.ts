/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Turns places in a text as the app holds it into places in a textarea and back. A textarea shows every line ending as
 *          one "\n", so after a "\r\n" its counting is one behind. Also cuts a text into coloured pieces for the tints.
 * SRP/DRY check: Pass - plain functions for exact-text.component.ts, without the page, so they can be tested.
 */
import type { TextPlace, TextTint } from '../contracts';

/** The text as a textarea has it. */
export const asShown = (text: string): string => (text.includes('\r') ? text.replace(/\r\n?/g, '\n') : text);

/** An offset in the textarea as one in the app's text. */
export function toModel(text: string, offset: number): number {
  let pair = text.indexOf('\r\n'), dropped = 0;
  while (pair !== -1 && pair - dropped < offset) {
    dropped += 1;
    pair = text.indexOf('\r\n', pair + 2);
  }
  return offset + dropped;
}

/** An offset in the app's text as one in the textarea. */
export function toShown(text: string, offset: number): number {
  let pair = text.indexOf('\r\n'), dropped = 0;
  while (pair !== -1 && pair < offset) {
    dropped += 1;
    pair = text.indexOf('\r\n', pair + 2);
  }
  return offset - dropped;
}

export function placeInModel(text: string, start: number, end: number): TextPlace {
  const from = toModel(text, start);
  return { start: from, length: toModel(text, end) - from };
}

export interface TintPiece { text: string; colour: string | null; }

/** The shown text in pieces, each with the colour of the last tint that covers it. Tints may be a keystroke behind the text,
 *  so what lies outside it is left out. */
export function tintPieces(text: string, tints: readonly TextTint[]): TintPiece[] {
  const shown = asShown(text);
  const cover = new Int32Array(shown.length);
  tints.forEach((tint, index) => {
    if (tint.length > 0) cover.fill(index + 1, Math.max(0, toShown(text, tint.start)), Math.max(0, toShown(text, tint.start + tint.length)));
  });
  const pieces: TintPiece[] = [];
  for (let start = 0; start < shown.length;) {
    let end = start + 1;
    while (end < shown.length && cover[end] === cover[start]) end += 1;
    pieces.push({ text: shown.slice(start, end), colour: cover[start] ? colourOf(tints[cover[start] - 1]) : null });
    start = end;
  }
  return pieces;
}

/** A tint may give the bare name of a colour, such as "--swan-lit", or any CSS colour made with one. */
const colourOf = (tint: TextTint): string => (tint.colour.startsWith('--') ? `var(${tint.colour})` : tint.colour);
