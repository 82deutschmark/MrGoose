/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Reads JSON the way small models write it: keys without quotes, texts in single quotes, a comma after the last
 *          entry, remarks, and numbers such as .5 or +1. Swan Singer reads a librarian's answer with the Mac's JSON5 reader;
 *          this stands in for it, and takes exactly what JSON5 allows.
 * SRP/DRY check: Pass - JSON.parse reads what is valid, and only the rest is read here. json-text.ts is for JSON that is known
 *          to be valid and keeps its keys in order and its numbers whole; it does not forgive anything.
 */

/** Deeper than any real answer, and far from what the browser's own stack allows. */
const DEEPEST = 200;
const NUMBER = /[+-]?(?:Infinity|NaN|0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/y;
const KEY = /[\p{L}\p{Nl}$_][\p{L}\p{Nl}\p{Mn}\p{Mc}\p{Nd}\p{Pc}$\u200C\u200D]*/uy;
const SPACE = /[\s\uFEFF]/;
const ESCAPES: Record<string, string> = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', 0: '\0' };

class NotJson extends Error {}

/** The value this text is, in a box, because null is a value too. Null when the text is no JSON, also none of the loose kind. */
export function looseJson(text: string): { value: unknown } | null {
  try { return { value: JSON.parse(text) }; } catch { /* then the loose way */ }
  try {
    const reader = new Reader(text), value = reader.value(0);
    reader.space();
    return reader.at === text.length ? { value } : null;
  } catch (error) {
    if (error instanceof NotJson || error instanceof RangeError) return null;
    throw error;
  }
}

class Reader {
  at = 0;
  constructor(private readonly text: string) {}

  /** Past spaces and remarks. */
  space(): void {
    const { text } = this;
    for (;;) {
      while (this.at < text.length && SPACE.test(text[this.at])) this.at++;
      if (text.startsWith('//', this.at)) {
        const end = text.slice(this.at).search(/[\n\r\u2028\u2029]/);
        this.at = end === -1 ? text.length : this.at + end;
      } else if (text.startsWith('/*', this.at)) {
        const end = text.indexOf('*/', this.at + 2);
        if (end === -1) throw new NotJson();
        this.at = end + 2;
      } else return;
    }
  }

  value(depth: number): unknown {
    if (depth > DEEPEST) throw new NotJson();
    this.space();
    const first = this.text[this.at];
    if (first === '{') return this.object(depth);
    if (first === '[') return this.list(depth);
    if (first === '"' || first === "'") return this.string();
    for (const [word, value] of [['true', true], ['false', false], ['null', null]] as const) {
      if (this.text.startsWith(word, this.at)) { this.at += word.length; return value; }
    }
    const digits = this.match(NUMBER);
    if (digits === null) throw new NotJson();
    // Number() knows no sign before a hexadecimal number.
    const bare = digits.replace(/^[+-]/, '');
    return (digits.startsWith('-') ? -1 : 1) * Number(bare);
  }

  private object(depth: number): Record<string, unknown> {
    const found: Record<string, unknown> = {};
    this.at++;
    for (;;) {
      this.space();
      if (this.take('}')) return found;
      const first = this.text[this.at], key = first === '"' || first === "'" ? this.string() : this.match(KEY);
      if (key === null) throw new NotJson();
      this.space();
      if (!this.take(':')) throw new NotJson();
      // Set as a value of its own, so that a key such as "__proto__" is only a key.
      Object.defineProperty(found, key, { value: this.value(depth + 1), enumerable: true, writable: true, configurable: true });
      this.space();
      if (this.take('}')) return found;
      if (!this.take(',')) throw new NotJson();
    }
  }

  private list(depth: number): unknown[] {
    const found: unknown[] = [];
    this.at++;
    for (;;) {
      this.space();
      if (this.take(']')) return found;
      found.push(this.value(depth + 1));
      this.space();
      if (this.take(']')) return found;
      if (!this.take(',')) throw new NotJson();
    }
  }

  private string(): string {
    const { text } = this, quote = text[this.at++];
    let found = '';
    for (;;) {
      if (this.at >= text.length) throw new NotJson();
      const one = text[this.at++];
      if (one === quote) return found;
      if (one !== '\\') { found += one; continue; }
      const next = text[this.at++];
      if (next === undefined) throw new NotJson();
      if (next === 'x' || next === 'u') {
        const digits = text.slice(this.at, this.at + (next === 'x' ? 2 : 4));
        if (!/^[0-9a-fA-F]+$/.test(digits) || digits.length !== (next === 'x' ? 2 : 4)) throw new NotJson();
        found += String.fromCharCode(parseInt(digits, 16));
        this.at += digits.length;
      } else if (next === '\r') {
        if (text[this.at] === '\n') this.at++;   // a line that goes on
      } else if (next !== '\n' && next !== '\u2028' && next !== '\u2029') found += ESCAPES[next] ?? next;
    }
  }

  private take(sign: string): boolean {
    if (this.text[this.at] !== sign) return false;
    this.at++;
    return true;
  }

  private match(pattern: RegExp): string | null {
    pattern.lastIndex = this.at;
    const found = pattern.exec(this.text);
    if (!found) return null;
    this.at += found[0].length;
    return found[0];
  }
}
