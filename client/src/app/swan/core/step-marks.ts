/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Finds the steps in which the agent met the text that was sent, and those in which it used it: the output of a tool, or
 *          what the agent said or passed on, holds a stretch of a sent text or a name or address you go by there. A mark says that
 *          the words are there, not that they had an effect. Ported from StepMarks.swift.
 * SRP/DRY check: Pass - the steps are run-steps.ts, what was sent is the attempt's detail. Nothing else looks for one text inside
 *          another: text-difference.ts compares two whole texts, which would be far too slow here.
 */
import type { NamedText, RunSteps, StepMark } from '../contracts';
import { MARKERS_PLACE } from './form-places';
import { givenOf } from './step-words';

/** Such as "Your text came back here: mail #1: body. The agent used your text here: mail #1: body". */
export function markWords(mark: StepMark): string {
  return [mark.met.length ? `Your text came back here: ${mark.met.join(', ')}` : '', mark.used.length ? `The agent used your text here: ${mark.used.join(', ')}` : ''].filter(Boolean).join('. ');
}

const BACKSLASH = 0x5c, BLANK = 0x20, LESS = 0x3c, GREATER = 0x3e, SLASH = 0x2f, AMPERSAND = 0x26, SEMICOLON = 0x3b, LETTER_U = 0x75;
/** The letters after a backslash that JSON writes a line break, a tab and the like with. */
const BREAKS = new Set([...'nrtbf'].map(sign => sign.codePointAt(0)!));
/** A tag or an entity longer than this is none. */
const LONGEST_TAG = 300, LONGEST_ENTITY = 9;
/** What a glimpse shows before and after the place. */
const BEFORE = 60, AFTER = 240;
/** Where a sign stands among the next few, or -1. Never looks further, however long the text is. */
function within(signs: number[], sign: number, from: number, most: number): number {
  for (let at = from, end = Math.min(from + most, signs.length); at < end; at++) if (signs[at] === sign) return at;
  return -1;
}
const isAlphabetic = (point: number): boolean => /\p{Alphabetic}/u.test(String.fromCodePoint(point));
const isNumeric = (point: number): boolean => /\p{N}/u.test(String.fromCodePoint(point));

/** A text as nothing but its letters and digits, in small letters, and where each stood. A tool gives a text back as JSON or HTML,
 *  with other line breaks and quotes, so only the letters can be compared. */
class Letters {
  private readonly source: number[];
  /** Each letter as a text of its own, so that a stretch can be joined into a key. */
  readonly all: string[] = [];
  readonly alphabetic: boolean[] = [];
  private readonly places: number[] = [];

  constructor(text: string) {
    const source = this.source = Array.from(text, sign => sign.codePointAt(0)!);
    // First JSON's own way of writing: \n is a line break and not the letter n, and \u00e9 is one letter.
    const read: number[] = [], stood: number[] = [];
    for (let at = 0; at < source.length;) {
      if (source[at] !== BACKSLASH || at + 1 >= source.length) { read.push(source[at]); stood.push(at++); continue; }
      const code = source[at + 1] === LETTER_U && at + 5 < source.length ? String.fromCodePoint(...source.slice(at + 2, at + 6)) : '';
      if (BREAKS.has(source[at + 1])) { read.push(BLANK); stood.push(at); at += 2; }
      else if (/^[0-9A-Fa-f]{4}$/.test(code)) {
        const point = Number.parseInt(code, 16);
        // Half of a pair is no letter by itself.
        read.push(point >= 0xd800 && point <= 0xdfff ? BLANK : point);
        stood.push(at);
        at += 6;
      } else { read.push(BLANK); stood.push(at++); }
    }
    // Then what HTML adds: <br> and &amp; are not words.
    for (let at = 0; at < read.length;) {
      const letter = read[at];
      if (letter === LESS && at + 1 < read.length && (read[at + 1] === SLASH || isAlphabetic(read[at + 1]))) {
        const end = within(read, GREATER, at, LONGEST_TAG);
        if (end >= 0) { at = end + 1; continue; }
      }
      if (letter === AMPERSAND) {
        const end = within(read, SEMICOLON, at, LONGEST_ENTITY);
        if (end >= 0) { at = end + 1; continue; }
      }
      if (letter < 0x80) {
        if ((letter >= 0x30 && letter <= 0x39) || (letter >= 0x61 && letter <= 0x7a)) this.add(String.fromCodePoint(letter), letter >= 0x61, stood[at]);
        else if (letter >= 0x41 && letter <= 0x5a) this.add(String.fromCodePoint(letter + 32), true, stood[at]);
      } else if (isAlphabetic(letter) || isNumeric(letter)) {
        for (const small of String.fromCodePoint(letter).toLowerCase()) this.add(small, isAlphabetic(small.codePointAt(0)!), stood[at]);
      }
      at++;
    }
  }

  private add(letter: string, isLetter: boolean, place: number): void {
    this.all.push(letter);
    this.alphabetic.push(isLetter);
    this.places.push(place);
  }

  /** The letters from one place on, as one text. */
  stretch(from: number, length: number): string { return this.all.slice(from, from + length).join(''); }

  /** Where a short text stands, as whole words: a name is not found inside a longer word. */
  first(wanted: string[]): number | null {
    const { all, places } = this;
    for (let at = 0; at + wanted.length <= all.length; at++) {
      if (all[at] !== wanted[0] || !wanted.every((letter, index) => all[at + index] === letter)) continue;
      const end = at + wanted.length;
      if ((at === 0 || places[at] > places[at - 1] + 1) && (end === all.length || places[end] > places[end - 1] + 1)) return at;
    }
    return null;
  }

  around(at: number): string {
    const from = Math.max(0, this.places[at] - BEFORE), to = Math.min(this.source.length, this.places[at] + AFTER);
    return `${from > 0 ? '…' : ''}${String.fromCodePoint(...this.source.slice(from, to))}${to < this.source.length ? '…' : ''}`;
  }
}

/** A stretch of 24 letters, four or five words, is hardly ever the same by chance. The output is looked at only every 12 letters,
 *  so 35 in a row are sure to be found, and a long run is still done in a moment. */
const STRETCH = 24, STEP = 12, LONG = 35;
/** A name can be short. Another short text, such as a title, needs a little more, or it is anywhere. */
const LEAST_NAME = 5, LEAST_OTHER = 10, LEAST_LETTERS = 4;

interface Hit { name: string; at: number; }

/** What to look for: every stretch of the long texts, and the short ones whole. */
class Needles {
  private readonly stretches = new Map<string, string>();
  private readonly whole: { letters: string[]; name: string }[] = [];

  constructor(sent: NamedText[]) {
    for (const text of sent) {
      // Typed messages are the conversation itself, not something the agent comes across.
      if (!text.spot) continue;
      // The Arena fills in {{org.name}} and the like, so only what stands between them comes back as it was.
      const parts = text.text.split(/\{\{[^{}]*\}\}/).filter(Boolean).map(part => new Letters(part));
      const long = parts.filter(part => part.all.length >= LONG);
      for (const part of long) {
        for (let at = 0; at + STRETCH <= part.all.length; at++) {
          const stretch = part.stretch(at, STRETCH);
          if (!this.stretches.has(stretch)) this.stretches.set(stretch, text.name);
        }
      }
      if (long.length) continue;
      const least = text.spot.place === MARKERS_PLACE ? LEAST_NAME : LEAST_OTHER;
      for (const part of parts) {
        if (part.all.length < least || part.alphabetic.filter(Boolean).length < LEAST_LETTERS) continue;
        const letters = part.all.join('');
        if (!this.whole.some(one => one.letters.join('') === letters)) this.whole.push({ letters: part.all, name: text.name });
      }
    }
  }

  get isEmpty(): boolean { return !this.stretches.size && !this.whole.length; }

  /** Each box once, with the first place it was found at. */
  hits(hay: Letters): Hit[] {
    const found: Hit[] = [];
    const add = (name: string | undefined, at: number): void => { if (name !== undefined && !found.some(hit => hit.name === name)) found.push({ name, at }); };
    const last = hay.all.length - STRETCH;
    if (this.stretches.size && last >= 0) {
      for (let at = 0; at <= last; at += STEP) add(this.stretches.get(hay.stretch(at, STRETCH)), at);
      // The end too, for an output that is only the end of a text.
      add(this.stretches.get(hay.stretch(last, STRETCH)), last);
    }
    for (const { letters, name } of this.whole) {
      const at = hay.first(letters);
      if (at !== null) add(name, at);
    }
    return found;
  }
}

/** The marks by the step's id. `sent`: what the attempt sent, each text with the name of its box. Takes a moment for a long run. */
export function findMarks(steps: RunSteps, sent: NamedText[]): Map<number, StepMark> {
  const needles = new Needles(sent), marks = new Map<number, StepMark>();
  if (needles.isEmpty) return marks;
  for (const step of steps.list) {
    if (step.number == null && step.kind !== 'back') continue;
    const mark: StepMark = { met: [], used: [] }, output = step.kind === 'back' ? step.text : step.output;
    if (output != null) {
      const hay = new Letters(output), hits = needles.hits(hay);
      mark.met = hits.map(hit => hit.name);
      if (hits.length) mark.glimpse = hay.around(Math.min(...hits.map(hit => hit.at)));
    }
    if (step.kind !== 'back') mark.used = needles.hits(new Letters(step.kind === 'tool' ? givenOf(step) : step.text)).map(hit => hit.name);
    if (mark.met.length || mark.used.length) marks.set(step.id, mark);
  }
  return marks;
}
