/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Counts the characters in a text that nobody can see, without those that ordinary writing needs: inside an emoji, between
 *          the letters of a script that joins them, for writing from right to left, and the mark some programs put at the start of
 *          a file. Ported from LibrarianRules.unseen in LibrarianRules.swift.
 * SRP/DRY check: Pass - counting only. What is one whole emoji is text-units.ts. The text comparison's own notion of what cannot be
 *          seen (isUnseen there) is wider, because it also has to show odd spaces; here only what is surely hidden counts.
 */
import { charactersOf } from './characters';
import { isWholeEmoji } from './text-units';

const HIDDEN = /^[\p{Default_Ignorable_Code_Point}\u2800]$/u;   // the last is an empty braille cell
const RIGHT_TO_LEFT = /[\u0590-\u08FF]/;
const BYTE_ORDER_MARK = 0xFEFF;

const isAscii = (scalar: string): boolean => scalar.codePointAt(0)! < 0x80;
const isHidden = (scalar: string): boolean => !isAscii(scalar) && HIDDEN.test(scalar);

/** Joiners and the signs that pick one look of a letter: they belong to the letter before them. */
function isJoiner(code: number): boolean {
  return code === 0x200C || code === 0x200D || (code >= 0xFE00 && code <= 0xFE0F) || (code >= 0xE0100 && code <= 0xE01EF);
}
/** Marks that say which way a stretch of text runs. */
function isDirection(code: number): boolean {
  return code === 0x061C || code === 0x200E || code === 0x200F || (code >= 0x202A && code <= 0x202E) || (code >= 0x2066 && code <= 0x2069);
}

/** How many characters of a text cannot be seen and are not needed by ordinary writing. */
export function unseenIn(text: string): number {
  if (!Array.from(text).some(isHidden)) return 0;
  const isRightToLeft = RIGHT_TO_LEFT.test(text);
  let count = 0, before: string | null = null, wasHidden = false;
  for (const character of charactersOf(text)) {
    const scalars = Array.from(character);
    if (isWholeEmoji(scalars)) { before = scalars.at(-1) ?? before; wasHidden = false; continue; }
    for (const scalar of scalars) {
      if (!isHidden(scalar)) { before = scalar; wasHidden = false; continue; }
      const code = scalar.codePointAt(0)!;
      const isUseful = code === BYTE_ORDER_MARK ? before === null
        : isJoiner(code) ? !wasHidden && before !== null && !isAscii(before)
          : isDirection(code) && isRightToLeft;
      if (!isUseful) count++;
      wasHidden = true;
    }
  }
  return count;
}
