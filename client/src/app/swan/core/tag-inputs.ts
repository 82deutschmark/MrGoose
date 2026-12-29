/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: Writes the input of a tool call in the form of a family that does not use JSON for it: a pair of tags for each value, or
 *          Gemma's bare form.
 * SRP/DRY check: Pass - one JSON object to pieces. Which form a family has is data in token-families.json.
 */
import { compareExactly } from './characters';
import { JsonNumber, type JsonObject, type JsonValue, onOneLine } from './json-text';
import type { TagPiece } from './tag-builder';
import type { InputForm } from './token-families';

/** `markup` splits a family's own text into real tokens and the rest. */
export function inputPieces(input: JsonObject, form: InputForm, markup: (template: string, key?: string) => TagPiece[]): TagPiece[] {
  if (form.form === 'bare') return bare(input, markup(form.quote));
  return [...input].flatMap(([key, value], index) => [
    ...(index ? [{ text: '\n' }] : []), ...markup(form.each[0], key), { text: valueText(value, form.words) }, ...markup(form.each[1], key),
  ]);
}

/** Text stands there as it is, everything else as JSON. `words` are a family's own for true, false and null. */
function valueText(value: JsonValue, words: readonly string[] = ['true', 'false', 'null']): string {
  if (typeof value === 'string') return value;
  return value === null ? words[2] : typeof value === 'boolean' ? words[value ? 0 : 1] : onOneLine(value);
}

/** No quotes around keys, a token of its own around text, no blanks, and keys sorted without regard to capitals. */
function bare(value: JsonValue, quote: TagPiece[]): TagPiece[] {
  if (typeof value === 'string') return [...quote, { text: value }, ...quote];
  if (Array.isArray(value)) return [{ text: '[' }, ...value.flatMap((one, index) => [{ text: index ? ',' : '' }, ...bare(one, quote)]), { text: ']' }];
  if (!(value instanceof Map)) return [{ text: value instanceof JsonNumber ? value.digits : String(value) }];
  const sorted = [...value].sort(([one], [other]) => compareExactly(one.toLowerCase(), other.toLowerCase()));
  return [{ text: '{' }, ...sorted.flatMap(([key, one], index) => [{ text: `${index ? ',' : ''}${key}:` }, ...bare(one, quote)]), { text: '}' }];
}
