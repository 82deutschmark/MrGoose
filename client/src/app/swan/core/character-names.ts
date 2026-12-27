/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What a character is called, such as "cyrillic small letter a" or "zero width joiner", so that a difference nobody can see
 *          can be written out. Knows everything that cannot be seen and every letter that passes for a Latin one; anything else gets
 *          its number, such as "U+4E00".
 * SRP/DRY check: Pass - looks names up or works them out from character-name-table.ts. Which characters are named where is
 *          text-difference-names.ts.
 */
import { NAME_STARTS, NAME_TABLE } from './character-name-table';

/** Those without a name in Unicode, or with a better known one. */
const PLAIN_NAMES: Readonly<Record<number, string>> = {
  0x00: 'null', 0x09: 'tab', 0x0A: 'line feed', 0x0D: 'carriage return', 0x1B: 'escape', 0x7F: 'delete', 0xFEFF: 'byte order mark',
};

/** What stands behind "with" for a letter that is put together from these. */
const MARKS: Readonly<Record<string, string>> = {
  '\u0300': 'grave', '\u0301': 'acute', '\u0302': 'circumflex', '\u0303': 'tilde', '\u0304': 'macron', '\u0306': 'breve', '\u0307': 'dot above',
  '\u0308': 'diaeresis', '\u0309': 'hook above', '\u030A': 'ring above', '\u030B': 'double acute', '\u030C': 'caron', '\u030F': 'double grave',
  '\u0311': 'inverted breve', '\u0313': 'psili', '\u0314': 'dasia', '\u031B': 'horn', '\u0323': 'dot below', '\u0324': 'diaeresis below',
  '\u0325': 'ring below', '\u0326': 'comma below', '\u0327': 'cedilla', '\u0328': 'ogonek', '\u032D': 'circumflex below', '\u032E': 'breve below',
  '\u0330': 'tilde below', '\u0331': 'line below', '\u0342': 'perispomeni',
};
/** Greek has its own words for some of them. */
const GREEK_MARKS: Readonly<Record<string, string>> = { '\u0300': 'varia', '\u0306': 'vrachy', '\u0308': 'dialytika' };

const MATH_LETTERS = 0x1D400, MATH_GREEK = 0x1D6A8, MATH_DIGITS = 0x1D7CE;
const MATH_STYLES = ['bold', 'italic', 'bold italic', 'script', 'bold script', 'fraktur', 'double-struck', 'bold fraktur', 'sans-serif',
  'sans-serif bold', 'sans-serif italic', 'sans-serif bold italic', 'monospace'];
const MATH_GREEK_STYLES = ['bold', 'italic', 'bold italic', 'sans-serif bold', 'sans-serif bold italic'];
const MATH_DIGIT_STYLES = ['bold', 'double-struck', 'sans-serif', 'sans-serif bold', 'monospace'];
const LETTERS_IN_STYLE = 52, GREEK_IN_STYLE = 58, DIGITS_IN_STYLE = 10;
const GREEK_ENDINGS = ['partial differential', 'epsilon symbol', 'theta symbol', 'kappa symbol', 'phi symbol', 'rho symbol', 'pi symbol'];

/** Made on first use, because most texts never need a name. */
let table: Map<number, string> | null = null;
const known = new Map<number, string>();

function listed(code: number): string | undefined {
  table ??= new Map(NAME_TABLE.split('\n').flatMap(line => {
    const cut = line.indexOf(' '), first = parseInt(line.slice(0, cut), 16);
    return line.slice(cut + 1).split(';').map((name, index): [number, string] =>
      [first + index, name[1] === ':' ? NAME_STARTS[name[0]] + name.slice(2) : name]);
  }));
  return table.get(code);
}

/** In small letters. */
export function characterName(character: string): string {
  const code = character.codePointAt(0)!;
  let name = known.get(code);
  if (name === undefined) known.set(code, name = nameOf(code) ?? `U+${code.toString(16).toUpperCase().padStart(4, '0')}`);
  return name;
}

function nameOf(code: number): string | null {
  const plain = PLAIN_NAMES[code] ?? listed(code);
  if (plain) return plain;
  const character = String.fromCodePoint(code);
  if (!/\P{Cn}/u.test(character)) return null;   // nobody has this place yet
  if (code >= 0xFF01 && code <= 0xFF5E) return `fullwidth ${nameOf(code - 0xFEE0)}`;
  if (code >= 0xFE00 && code <= 0xFE0F) return `variation selector-${code - 0xFE00 + 1}`;
  if (code >= 0xE0100 && code <= 0xE01EF) return `variation selector-${code - 0xE0100 + 17}`;
  if (code >= MATH_LETTERS && code <= 0x1D7FF) return mathName(code);
  const small = smallLetterOf(character);
  // A small letter with a name of its own, such as "io", passes it on to its capital. Greek capitals name one mark in another way.
  return (small && listed(small) ? capitalName(small) : composedName(character)) ?? (small ? capitalName(small) : null);
}

/** Such as "latin small letter e with acute", from the letter and its marks. */
function composedName(character: string): string | null {
  const [base, ...marks] = character.normalize('NFD');
  const start = marks.length ? nameOf(base.codePointAt(0)!) : null;
  if (!start) return null;
  const isGreek = start.startsWith('greek'), names = marks.map(mark => {
    if (!isGreek) return MARKS[mark];
    if (mark === '\u0301') return character < '\u0400' ? 'tonos' : 'oxia';
    if (mark === '\u0345') return start.includes('capital') ? 'prosgegrammeni' : 'ypogegrammeni';
    return GREEK_MARKS[mark] ?? MARKS[mark];
  });
  return names.every(Boolean) ? `${start} with ${names.join(' and ')}` : null;
}

/** 0 for what is no capital, and for the few whose small letter is written with two. */
function smallLetterOf(character: string): number {
  const small = character.toLowerCase(), code = small.codePointAt(0)!;
  return small === character || small.length !== String.fromCodePoint(code).length ? 0 : code;
}

function capitalName(small: number): string | null {
  const name = nameOf(small);
  if (!name) return null;
  // A letter that is small capitals already has a capital too: "latin capital letter small capital i".
  if (name.includes('letter small capital')) return name.replace('letter', 'capital letter');
  return name.startsWith('small ') ? name.slice('small '.length) : name.replace('small', 'capital');
}

/** The mathematical letters stand in one order for each style, so their names follow from the place. */
function mathName(code: number): string | null {
  if (code >= MATH_DIGITS) {
    const at = code - MATH_DIGITS;
    return `mathematical ${MATH_DIGIT_STYLES[Math.floor(at / DIGITS_IN_STYLE)]} ${nameOf(0x30 + at % DIGITS_IN_STYLE)}`;
  }
  if (code >= MATH_GREEK) {
    const at = code - MATH_GREEK, style = MATH_GREEK_STYLES[Math.floor(at / GREEK_IN_STYLE)];
    return style ? `mathematical ${style} ${greekPart(at % GREEK_IN_STYLE)}` : null;
  }
  const at = code - MATH_LETTERS, style = MATH_STYLES[Math.floor(at / LETTERS_IN_STYLE)], place = at % LETTERS_IN_STYLE;
  return style ? `mathematical ${style} ${place < 26 ? 'capital' : 'small'} ${String.fromCharCode(97 + place % 26)}` : null;
}

/** 25 capitals, nabla, 25 small letters and 7 other signs. */
function greekPart(place: number): string {
  if (place === 17) return 'capital theta symbol';
  if (place === 25) return 'nabla';
  if (place > 50) return GREEK_ENDINGS[place - 51];
  const letter = nameOf(0x3B1 + (place < 25 ? place : place - 26))!.replace('greek small letter ', '');
  return `${place < 25 ? 'capital' : 'small'} ${letter}`;
}
