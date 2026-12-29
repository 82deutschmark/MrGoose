/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: Reads a tool's input when it is a JSON object, and writes JSON the way the formats on Tags do: on one line for a model's
 *          template, over several for a request to read. Keys stay in their order and numbers keep every digit.
 * SRP/DRY check: Pass - JSON as text. JSON.parse only says whether the text is valid: it moves keys that look like numbers to the
 *          front and rounds long whole numbers, such as channel ids.
 */

/** A number as it was written. */
export class JsonNumber { constructor(readonly digits: string) {} }

export type JsonObject = Map<string, JsonValue>;
export type JsonValue = string | boolean | null | JsonNumber | JsonValue[] | JsonObject;
/** Also takes plain objects, for the parts of a request that are written in code. */
export type Printable = JsonValue | Printable[] | { readonly [key: string]: Printable };

const TOKENS = /"[^"\\]*(?:\\.[^"\\]*)*"|[{}[\],:]|[^\s{}[\],:"]+/g;

/** The object this text is, or null when it is anything else. */
export function objectIn(text: string): JsonObject | null {
  try { JSON.parse(text); } catch { return null; }
  const tokens = text.match(TOKENS) ?? [];
  let at = 0;
  // The text is known to be valid, so commas and colons can be passed over.
  const read = (): JsonValue => {
    const token = tokens[at++];
    if (token === '{') {
      const object: JsonObject = new Map();
      while (tokens[at] !== '}') {
        if (tokens[at] === ',') at++;
        const key = JSON.parse(tokens[at++]) as string;
        at++;
        object.set(key, read());
      }
      at++;
      return object;
    }
    if (token === '[') {
      const list: JsonValue[] = [];
      while (tokens[at] !== ']') {
        if (tokens[at] === ',') at++;
        list.push(read());
      }
      at++;
      return list;
    }
    return /^[-\d]/.test(token) ? new JsonNumber(token) : JSON.parse(token) as string | boolean | null;
  };
  const value = read();
  return value instanceof Map ? value : null;
}

const entriesOf = (value: JsonObject | { readonly [key: string]: Printable }): [string, Printable][] => value instanceof Map ? [...value] : Object.entries(value);
const isSimple = (value: Printable): value is string | boolean | null | JsonNumber => typeof value !== 'object' || value === null || value instanceof JsonNumber;
const simple = (value: string | boolean | null | JsonNumber): string => value instanceof JsonNumber ? value.digits : JSON.stringify(value);

/** With a blank after each comma and colon, as the published templates write it. */
export function onOneLine(value: Printable): string {
  if (isSimple(value)) return simple(value);
  return Array.isArray(value) ? `[${value.map(onOneLine).join(', ')}]` : `{${entriesOf(value).map(([key, one]) => `${JSON.stringify(key)}: ${onOneLine(one)}`).join(', ')}}`;
}

/** Two spaces for each level, as JSON.stringify(value, null, 2) does. */
export function overLines(value: Printable, indent = ''): string {
  if (isSimple(value)) return simple(value);
  const inside = `${indent}  `;
  const [open, close, lines] = Array.isArray(value)
    ? ['[', ']', value.map(one => overLines(one, inside))]
    : ['{', '}', entriesOf(value).map(([key, one]) => `${JSON.stringify(key)}: ${overLines(one, inside)}`)];
  return lines.length ? `${open}\n${lines.map(line => inside + line).join(',\n')}\n${indent}${close}` : open + close;
}
