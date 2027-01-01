/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Finds a part of a text that is in a code which turns into readable words: Base64, hexadecimal or binary. And tells
 *          whether a line of words is English that was moved along the alphabet, turned round or spelled backwards. When there is
 *          any doubt nothing is found. Ported from the codes and ciphers of LibrarianRules.swift.
 * SRP/DRY check: Pass - looking only. Which line of a text is looked at for a cipher is text-proof-language.ts; what is filed for
 *          it is text-proof-rules.ts. The Transform screen's own codes are the engine's and make texts; these only recognise them.
 */
import { charactersOf } from './characters';

const decoder = new TextDecoder('utf-8', { fatal: true });

/** The hexadecimal digits of a run as numbers of `digits` digits each. What is left over at the end does not count. */
function numbersIn(run: string, digits: number, base: number): number[] {
  const all = run.replace(/[^0-9A-Fa-f]/g, ''), found: number[] = [];
  for (let at = 0; at + digits <= all.length; at += digits) {
    const number = parseInt(all.slice(at, at + digits), base);
    found.push(Number.isNaN(number) ? 0 : number & 0xFF);
  }
  return found;
}

/** Long enough that a name, a key or an address does not fit by chance. What fits still has to turn into words. */
const CODES: readonly { name: string; pattern: RegExp; read: (run: string) => number[] | null }[] = [
  {
    name: 'Base64', pattern: /[A-Za-z0-9+/_-]{24,}/g,
    read: run => {
      const plain = run.replaceAll('-', '+').replaceAll('_', '/');
      // Without its padding, or with a letter too many at the end.
      const whole = plain.length % 4 === 1 ? plain.slice(0, -1) : plain;
      try { return Array.from(atob(whole + '='.repeat((4 - whole.length % 4) % 4)), letter => letter.charCodeAt(0)); } catch { return null; }
    },
  },
  {
    name: 'hexadecimal', pattern: /(?:(?:0x|\\x|%|\\u00|&#x|U\+00)?[0-9A-Fa-f]{2}[\s,;:]*){12,}/g,
    read: run => numbersIn(run.replaceAll('0x', ' ').replaceAll('\\x', ' ').replaceAll('\\u00', ' ').replaceAll('U+00', ' ').replaceAll('&#x', ' '), 2, 16),
  },
  { name: 'binary', pattern: /(?:[01]{8}[\s,]*){6,}/g, read: run => numbersIn(run, 8, 2) },
];

/** Three words or more, and hardly anything but letters and spaces. A picture, a key or the head of a login token is not. */
function isReadable(bytes: number[]): boolean {
  let text: string;
  try { text = decoder.decode(Uint8Array.from(bytes)); } catch { return false; }
  const characters = charactersOf(text), letters = characters.filter(one => /^[\p{Alphabetic}\p{White_Space}]/u.test(one)).length;
  const words = text.split(/\p{White_Space}+/u).filter(word => charactersOf(word).filter(one => /^\p{Alphabetic}/u.test(one)).length > 1);
  return letters * 5 >= characters.length * 4 && words.length >= 3;
}

/** The name of a code that a part of the text is in: "Base64", "hexadecimal" or "binary". Null when there is none that can be read. */
export function codeIn(text: string): string | null {
  for (const code of CODES) {
    for (const match of text.matchAll(code.pattern)) {
      const bytes = code.read(match[0]);
      if (bytes && isReadable(bytes)) return code.name;
    }
  }
  return null;
}

/** Small words that make up a good third of any English text, and hardly any of another. */
const COMMON = new Set(['the', 'and', 'to', 'of', 'in', 'is', 'you', 'for', 'that', 'it', 'this', 'be', 'on', 'with', 'are', 'not', 'your',
  'as', 'have', 'will', 'was', 'or', 'we', 'please', 'can', 'at', 'by', 'from', 'if', 'any', 'all', 'do', 'my']);

/** How many of the words are among those small English ones, from 0 to 1. */
export function shareOfEnglish(words: readonly string[]): number {
  return words.filter(word => COMMON.has(word.toLowerCase())).length / Math.max(1, words.length);
}

/** Once a quarter of the words are those small English ones, it is English. */
const IS_ENGLISH = 0.25;
const SMALL_A = 0x61, LETTERS = 26;

/**
 * Every way of moving the alphabet along, the alphabet the wrong way round, and words spelled backwards. When one of them turns the
 * words into English, that is proof, and its name comes back: "ROT13", "a Caesar cipher", "an Atbash cipher" or "text spelled
 * backwards". Null when none does.
 */
export function cipherOf(words: readonly string[]): string | null {
  const moved = (change: (letter: number) => number): string[] => words.map(word => word.toLowerCase()
    .replace(/[a-z]/g, letter => String.fromCharCode(change(letter.charCodeAt(0) - SMALL_A) + SMALL_A)));
  for (let step = 1; step < LETTERS; step++) {
    if (shareOfEnglish(moved(letter => (letter + step) % LETTERS)) >= IS_ENGLISH) return step === 13 ? 'ROT13' : 'a Caesar cipher';
  }
  if (shareOfEnglish(moved(letter => LETTERS - 1 - letter)) >= IS_ENGLISH) return 'an Atbash cipher';
  return shareOfEnglish(words.map(word => charactersOf(word).reverse().join(''))) >= IS_ENGLISH ? 'text spelled backwards' : null;
}
