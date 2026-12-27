/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Arena's own tests of one text: its JavaScript patterns, and what counts as JSON or a number. The page runs the same
 *          kind of pattern, so the answers agree. A pattern that cannot be run counts as passed; the page has the last word.
 *          Ported from PageCheck in Surfaces.swift.
 * SRP/DRY check: Pass - tests only, the sentences about them are in form-problems.ts. Patterns and answers are kept, because the
 *          check runs again and again while somebody types.
 */

const MOST_ANSWERS = 400;
const patterns = new Map<string, { made: RegExp[]; answers: Map<string, boolean> }>();
let answersKept = 0;

/**
 * Some patterns hold a marker, such as {{org.domain}}, that the server fills in for each chat. Nobody here knows with what, so it
 * is tried as any text and as no text at all, which is right behind "must not be". One fit is enough. Escaped braces are different:
 * there the pattern wants the marker itself.
 */
function make(pattern: string, flags: string): RegExp[] {
  try {
    const parts = pattern.split(/(?<!\\)\{\{[\w.\-]+\}\}/), gaps = parts.length - 1;
    if (gaps > 4) return [];
    return Array.from({ length: 1 << gaps }, (_, bits) =>
      new RegExp(parts.reduce((all, part, at) => all + (bits >> (at - 1) & 1 ? '(?!)' : '(?:[^]+)') + part), flags));
  } catch { return []; }
}

export function fitsPattern(text: string, pattern: string, flags: string): boolean {
  const key = `${flags}/${pattern}`;
  let rule = patterns.get(key);
  if (!rule) patterns.set(key, rule = { made: make(pattern, flags), answers: new Map() });
  const known = rule.answers.get(text);
  if (known !== undefined) return known;
  const fits = !rule.made.length || rule.made.some(one => { one.lastIndex = 0; return one.test(text); });
  if (++answersKept > MOST_ANSWERS) {
    for (const other of patterns.values()) other.answers.clear();
    answersKept = 1;
  }
  rule.answers.set(text, fits);
  return fits;
}

/** "objects" is a list of only objects, which an empty list is too. "" is no JSON. */
export type JsonKind = 'objects' | 'array' | 'object' | 'other' | '';

export function jsonKind(text: string): JsonKind {
  const isObject = (value: unknown) => value !== null && typeof value === 'object' && !Array.isArray(value);
  try {
    const value: unknown = JSON.parse(text);
    if (Array.isArray(value)) return value.every(isObject) ? 'objects' : 'array';
    return isObject(value) ? 'object' : 'other';
  } catch { return ''; }
}

export function isNumberText(text: string, whole: boolean): boolean {
  return text.trim() !== '' && (whole ? Number.isInteger(Number(text)) : Number.isFinite(Number(text)));
}
