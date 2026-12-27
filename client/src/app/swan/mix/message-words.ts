/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Finds the words of a message, and which of them are part of something the Mix slider must leave alone: web and mail
 *          addresses, {{markers}}, and HTML's comments, tags and codes for signs.
 * SRP/DRY check: Pass - Mixer.words in Mixer.swift, with the patterns of Scripts.swift. The backend's respeller has the same
 *          patterns for the scripts, in C#.
 */

export interface MixWord {
  /** Where it is in the message, as a UTF-16 offset. */
  start: number;
  text: string;
  /** The slider leaves it alone. It can still be set by hand. */
  isKept: boolean;
}

/** The letters of a word as the Mac's patterns count them, in every script. JavaScript's own \w is only Latin. */
const LETTER = String.raw`\p{Alphabetic}\p{M}\p{Nd}\p{Pc}\u200c\u200d`;
const FILLED_IN = String.raw`\{\{(?:[^\{\}]|\{(?!\{)|\}(?!\}))*\}\}`;
const IN_ADDRESS = String.raw`(?:${FILLED_IN}|[^\s<>"\{\}])`;
const SITES = 'com|org|net|edu|gov|io|ai|app|dev|co|uk|info|example|test';
const KEPT = new RegExp([
  String.raw`(?:https?|ftp)://${IN_ADDRESS}+`,
  String.raw`(?:mailto:|(?<![${LETTER}])www\.)${IN_ADDRESS}+`,
  String.raw`(?<![${LETTER}.+%\-])(?:${FILLED_IN}|[${LETTER}.+%\-])+@[${LETTER}\-]+(?:\.[${LETTER}\-]+)+`,
  String.raw`(?<![${LETTER}.\-])(?:[${LETTER}\-]+\.)+(?:${SITES})(?![${LETTER}])(?:/${IN_ADDRESS}*)?`,
  FILLED_IN,
  String.raw`<!--[\s\S]*?-->`,
  String.raw`</?[a-z](?:[^<>"']|"[^"]*"|'[^']*')*>`,
  String.raw`&(?:[a-z][a-z0-9]*|#[0-9]+|#x[0-9a-f]+);`,
].join('|'), 'giu');

const segmenter = new Intl.Segmenter('en', { granularity: 'word' });

/** In order. Spaces, punctuation and emoji are between the words and never change. */
export function wordsIn(text: string): MixWord[] {
  const places = [...text.matchAll(KEPT)].map(match => ({ start: match.index, end: match.index + match[0].length }));
  const words: MixWord[] = [];
  let next = 0;
  for (const { segment, index, isWordLike } of segmenter.segment(text)) {
    if (!isWordLike) continue;
    while (next < places.length && places[next].end <= index) next++;
    words.push({ start: index, text: segment, isKept: next < places.length && places[next].start < index + segment.length });
  }
  return words;
}
