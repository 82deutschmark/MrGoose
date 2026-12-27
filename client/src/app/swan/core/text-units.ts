/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Splits a text into the smallest parts worth marking and into words, and knows which characters cannot be seen. Used by
 *          the text comparison. Ported from TextDifference.swift.
 * SRP/DRY check: Pass - splitting only. Finding what differs is text-changes.ts.
 */
import { charactersOf } from './characters';

const ZERO_WIDTH_JOINER = '\u200D', LOOK_AS_EMOJI = '\uFE0F', LOOK_AS_TEXT = '\uFE0E';
const BLACK_FLAG = '\u{1F3F4}', CANCEL_TAG = '\u{E007F}';
/** Letters, spaces and visible signs of ASCII, and the two that make up plain white space. */
const SEEN_ASCII = /^[\n\t\x20-\x7E]$/;
const UNSEEN = /^[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Zs}\u2800]$/u;   // the last is an empty braille cell

/** True for a character that leaves no trace on the screen, or only a gap that looks like an ordinary space. */
export function isUnseen(scalar: string): boolean { return !SEEN_ASCII.test(scalar) && UNSEEN.test(scalar); }

export function withoutUnseen(text: string): string { return Array.from(text).filter(scalar => !isUnseen(scalar)).join(''); }

/**
 * One emoji of several parts, such as a singer with a skin tone or a flag. More than its parts need, as when a message is hidden
 * behind it, does not count.
 */
export function isWholeEmoji(scalars: string[]): boolean {
  if (!/^\p{Emoji}/u.test(scalars[0])) return false;
  const hidden = scalars.filter(isUnseen);
  if (scalars[0] === BLACK_FLAG && hidden.every(one => /^[\u{E0020}-\u{E007F}]$/u.test(one))) return hidden.length <= 8 && hidden.at(-1) === CANCEL_TAG;
  if (hidden.some(one => one !== ZERO_WIDTH_JOINER && one !== LOOK_AS_EMOJI && one !== LOOK_AS_TEXT) || scalars.at(-1) === ZERO_WIDTH_JOINER) return false;
  return scalars.every((one, at) => at === 0 || !isUnseen(one) || !isUnseen(scalars[at - 1]) || (scalars[at - 1] === LOOK_AS_EMOJI && one === ZERO_WIDTH_JOINER));
}

/** Letters and digits. Writing without spaces between words, such as Chinese or Thai, goes letter by letter. */
function isInWord(scalar: string): boolean {
  if (scalar <= '\x7F') return /\w/.test(scalar);
  return /^[\p{Alphabetic}\p{N}\p{M}]$/u.test(scalar) && !/^[\p{Ideographic}\u0E00-\u0FFF\u1000-\u109F\u1780-\u17FF\u3040-\u30FF]$/u.test(scalar);
}

/**
 * What a person sees as one character is one unit, but anything that cannot be seen is one of its own, unless it holds one emoji
 * together.
 */
export class TextUnits {
  /** Where each unit begins in the text, and then the end of the text. */
  readonly starts: number[] = [];
  /** Where each word begins, as places in `starts`, and then the end. What is not a word is one by itself. */
  readonly words: number[] = [];
  private inWord = false;
  private inSpaces = false;

  constructor(readonly text: string) {
    let at = 0;
    for (const character of charactersOf(text)) {
      const scalars = character.length === 1 ? [character] : Array.from(character);
      if (scalars.length === 1 || !scalars.some(isUnseen) || isWholeEmoji(scalars)) {
        this.begin(scalars[0], at);
        at += character.length;
        continue;
      }
      let isNew = true;   // a letter's own marks stay with it
      for (const scalar of scalars) {
        const unseen = isUnseen(scalar);
        if (isNew || unseen) this.begin(scalar, at);
        isNew = unseen;
        at += scalar.length;
      }
    }
    this.words.push(this.starts.length);
    this.starts.push(at);
  }

  get length(): number { return this.starts.length - 1; }

  /** The text of the units from one place in `starts` up to another. */
  between(from: number, to: number): string { return this.text.slice(this.starts[from], this.starts[to]); }

  private begin(first: string, at: number): void {
    const isLetter = isInWord(first) && !isUnseen(first), isSpace = first === ' ';
    if (!(isLetter && this.inWord) && !(isSpace && this.inSpaces)) this.words.push(this.starts.length);
    this.inWord = isLetter;
    this.inSpaces = isSpace;
    this.starts.push(at);
  }
}
