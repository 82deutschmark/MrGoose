/*
 * Author: Claude Opus 5.6; finding words and changing a few in place by Claude Mythos 5.2
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: Turns places in a text as the app holds it into places in a textarea and back. A textarea shows every line ending as
 *          one "\n", so after a "\r\n" its counting is one behind. Also cuts a text into coloured pieces for the tints, finds the
 *          places where some words stand, and says where a place is after a few words were changed.
 * SRP/DRY check: Pass - plain functions for exact-text.component.ts, without the page, so they can be tested. `movedBy` is
 *          Reach.moved in ExactTextView.swift.
 */
import type { TextEdit, TextPlace, TextTint } from '../contracts';

export type { TextEdit } from '../contracts';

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

// ── finding ──

/** Every place where these words stand in the text, in order and never one over another. Capital and small letters count as the
 *  same; everything else has to be there exactly, spaces too. No words, no places. */
export function findPlaces(text: string, words: string): TextPlace[] {
  if (!words) return [];
  // Read as plain letters: every sign that means something to a pattern is taken as itself.
  const pattern = new RegExp(words.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'), 'giu');
  const places: TextPlace[] = [];
  for (let found = pattern.exec(text); found; found = pattern.exec(text)) places.push({ start: found.index, length: found[0].length });
  return places;
}

/** The first of these places that begins at `from` or later, or the first of all when none does. -1 when there are none. */
export function placeFrom(places: readonly TextPlace[], from: number): number {
  const at = places.findIndex(place => place.start >= from);
  return at === -1 && places.length ? 0 : at;
}

// ── a few words changed in place ──

/** The edits as a textarea counts them, in the order of the text. Null when one lies outside the text or two lie over each other. */
export function editsAsShown(text: string, edits: readonly TextEdit[]): TextEdit[] | null {
  const shown = edits.map(edit => {
    const start = toShown(text, edit.start);
    return { start, length: toShown(text, edit.start + edit.length) - start, text: asShown(edit.text) };
  }).sort((one, other) => one.start - other.start);
  const all = asShown(text).length;
  let end = 0;
  for (const edit of shown) {
    if (!Number.isInteger(edit.start) || !Number.isInteger(edit.length) || edit.length < 0 || edit.start < end || edit.start + edit.length > all) return null;
    end = edit.start + edit.length;
  }
  return shown;
}

/** Where a place in the old text is in the new one. One inside a changed word goes behind it. `edits` are in order. */
export function movedBy(at: number, edits: readonly TextEdit[]): number {
  return edits.reduce((now, edit) => {
    const end = edit.start + edit.length, longer = edit.text.length - edit.length;
    if (end <= at) return now + longer;
    return edit.start < at ? now + end - at + longer : now;
  }, at);
}
