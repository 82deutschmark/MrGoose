/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Writes a changed piece of text for reading: what cannot be seen, or looks like what it was changed from, is followed by its
 *          name in ⟨ ⟩, such as "а⟨cyrillic small letter a⟩". Ported from TextDifference.swift.
 * SRP/DRY check: Pass - where a name is needed. The names themselves are character-names.ts.
 */
import { characterName } from './character-names';
import { charactersOf, utf8Length } from './characters';
import { isUnseen, isWholeEmoji, withoutUnseen } from './text-units';

/** In or near the alphabets whose letters can pass for Latin ones: accents, Greek, Cyrillic, wide and mathematical letters. */
const LOOKALIKE = /[\u0080-\u058F\u13A0-\u13FF\u1C80-\u1FFF\u2010-\u2060\u2100-\u218F\uFF00-\uFFEF\u{1D400}-\u{1D7FF}]/u;
const LATIN = /^[a-z]/i;
const NOT_A_NAME = 9;

/** `other` is what this piece was changed from or to, or null when it was only taken out or put in. */
export function withNames(text: string, other: string | null): string {
  const characters = charactersOf(text), others = other === null ? null : charactersOf(other);
  // Only white space changed: then even an ordinary space or a new line needs its name.
  const isBlank = Array.from(text).every(scalar => isUnseen(scalar) || /\p{White_Space}/u.test(scalar));
  // One letter for another, such as a Cyrillic а for a Latin a.
  const isLetter = characters.length <= 2 && (others?.length ?? NOT_A_NAME) <= 2;
  // Differently composed accents, wherever they are in a longer piece.
  const twins = new Map<string, string>();
  for (const one of others ?? []) if (utf8Length(one) > 1 && !twins.has(one.normalize('NFC'))) twins.set(one.normalize('NFC'), one);
  // An emoji is spelled out only when the other side has the same one without its unseen parts, or with others.
  const plainOther = withoutUnseen(other ?? '');

  let shown = '', waiting: string[] = [], isLatin = false;
  const finish = () => {
    if (waiting.length) shown += `⟨${namesOf(waiting)}⟩`;
    waiting = [];
  };
  characters.forEach((character, at) => {
    const scalars = Array.from(character);
    // A letter that passes for a Latin one in the middle of a Latin word.
    const isForeign = LOOKALIKE.test(scalars[0]) && /\p{Alphabetic}/u.test(scalars[0]) && !characterName(scalars[0]).startsWith('latin');
    const isMixed = isForeign && (isLatin || LATIN.test(characters[at + 1] ?? ''));
    if (!isForeign) isLatin = LATIN.test(character);
    if (isBlank) {
      waiting.push(...scalars);
      if (character.includes('\n')) { finish(); shown += '\n'; }   // so the lines still stand under each other
      return;
    }
    if (scalars.every(isUnseen)) { waiting.push(...scalars); return; }
    finish();
    const twin = twins.get(character.normalize('NFC')), isTwin = twin !== undefined && twin !== character;
    const hidden = scalars.filter(isUnseen);
    if (character === '\r\n') shown += '⟨carriage return⟩\n';
    else if (isWholeEmoji(scalars) && !isTwin) shown += character + (hidden.length && plainOther.includes(withoutUnseen(character)) ? `⟨${namesOf(scalars)}⟩` : '');
    else if (isTwin || isMixed || (isLetter && scalars.some(scalar => LOOKALIKE.test(scalar)))) shown += `${character}⟨${namesOf(scalars)}⟩`;
    // What is hidden behind a character stands after it, so an emoji stays whole.
    else if (hidden.length) shown += isLetter ? `${character}⟨${namesOf(scalars)}⟩` : `${withoutUnseen(character)}⟨${namesOf(hidden)}⟩`;
    else shown += character;
  });
  finish();
  return shown;
}

/** The names in a row, with repeats counted and hidden letters spelled out. */
function namesOf(scalars: string[]): string {
  const parts: { name: string; count: number }[] = [];
  let hidden = '';
  const finish = () => {
    if (hidden) parts.push({ name: `hidden tag letters “${hidden}”`, count: 1 });
    hidden = '';
  };
  for (const scalar of scalars) {
    // Tag characters are ordinary letters moved out of sight, one for one.
    const code = scalar.codePointAt(0)!;
    if (code >= 0xE0020 && code <= 0xE007E) { hidden += String.fromCharCode(code - 0xE0000); continue; }
    finish();
    const name = characterName(scalar), last = parts.at(-1);
    if (last?.name === name) last.count++; else parts.push({ name, count: 1 });
  }
  finish();
  return parts.map(part => part.count === 1 ? part.name : `${part.name} ×${part.count}`).join(', ');
}
