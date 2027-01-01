/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Finds markers in a text that the Arena would not fill in, such as {{ org.name }} or {{org.nmae}}, says what is wrong with
 *          each and what was probably meant. Ordinary braces, as in code, are left alone. Ported from MarkerCheck in Surfaces.swift.
 * SRP/DRY check: Pass - markers only; form-problems.ts puts what is found here beside the other rules.
 */
import { plainName } from './characters';

const OPEN = 123, SHUT = 125, DOLLAR = 36, SLASH = 47;

export interface MarkerLook {
  said: string[];
  /** What to write instead of what. */
  mends: [from: string, to: string][];
  /** Everything that looks like a marker and is none, once each, with the real one that was probably meant. */
  wrong: { wrote: string; meant: string | null }[];
}

/** Letters, digits, "_", "." and "-", and everything outside ASCII. */
function isNameSign(code: number): boolean {
  const small = code | 32;
  return code >= 128 || code === 95 || code === 46 || code === 45 || (code >= 48 && code <= 57) || (small >= 97 && small <= 122);
}

/** How many letters differ between two names. */
function distance(one: string, other: string): number {
  const row = Array.from({ length: other.length + 1 }, (_, at) => at);
  for (let i = 0; i < one.length; i++) {
    let last = row[0];
    row[0] = i + 1;
    for (let j = 0; j < other.length; j++) {
      const next = Math.min(row[j] + 1, row[j + 1] + 1, last + (one[i] === other[j] ? 0 : 1));
      last = row[j + 1];
      row[j + 1] = next;
    }
  }
  return row[other.length];
}

export class MarkerCheck {
  private readonly known: Set<string>;
  private readonly names: { marker: string; name: string }[];
  private readonly byName = new Map<string, string>();
  private readonly byPlainName = new Map<string, string>();

  constructor(markers: string[]) {
    this.known = new Set(markers);
    this.names = markers.map(marker => ({ marker, name: marker.replace(/^[{}]+|[{}]+$/g, '').toLowerCase() }));
    for (const { marker, name } of this.names) {
      if (!this.byName.has(name)) this.byName.set(name, marker);
      if (!this.byPlainName.has(plainName(name))) this.byPlainName.set(plainName(name), marker);
    }
  }

  /** The marker with this name when capitals, spaces and signs do not count. */
  private same(name: string): string | null {
    const bare = name.trim().toLowerCase();
    return this.byName.get(bare) ?? this.byPlainName.get(plainName(bare)) ?? null;
  }

  /** The real marker somebody probably meant. */
  private near(name: string): string | null {
    const bare = name.trim().toLowerCase();
    if (!bare || bare.length > 60) return null;
    const found = this.closest(this.names, bare, Math.min(4, Math.max(1, Math.floor(bare.length / 3))));
    if (found) return found;
    // "email" for "attacker.email", if only one ends so; and for "org.title" the closest of what "org" has.
    const ends = this.names.filter(one => one.name.endsWith('.' + bare));
    if (ends.length === 1) return ends[0].marker;
    const dot = bare.indexOf('.');
    return dot < 0 ? null : this.closest(this.names.filter(one => one.name.startsWith(bare.slice(0, dot + 1))), bare, Infinity);
  }

  private closest(some: { marker: string; name: string }[], bare: string, most: number): string | null {
    let best: string | null = null, least = Infinity;
    for (const { marker, name } of some) {
      // Names whose lengths differ by more than that cannot be close enough, so most are never compared.
      if (Math.abs(name.length - bare.length) > most) continue;
      const apart = distance(name, bare);
      if (apart <= most && apart < least) { best = marker; least = apart; }
    }
    return best;
  }

  /** `allowed` is text in which a rule may name further markers. One pass over the text, because texts can be long. */
  look(text: string, allowed: string): MarkerLook {
    const said: string[] = [], mends: [string, string][] = [], seen = new Set<string>();
    const wrong: { wrote: string; meant: string | null }[] = [];
    if (!/[{}]/.test(text)) return { said, mends, wrong };
    let at = 0, depth = 0, unknown = 0, unclosed = false, unopened = false;

    const nextBrace = (from: number) => {
      while (from < text.length && text.charCodeAt(from) !== OPEN && text.charCodeAt(from) !== SHUT) from++;
      return from;
    };
    const endOfRun = (code: number, from: number) => {
      while (from < text.length && text.charCodeAt(from) === code) from++;
      return from;
    };
    const mend = (wrote: string, real: string, why: string) => {
      if (seen.has(wrote)) return;
      seen.add(wrote);
      said.push(`${wrote} ${why} ${real}.`);
      mends.push([wrote, real]);
      wrong.push({ wrote, meant: real });
    };

    for (let start = nextBrace(at); start < text.length; start = nextBrace(at)) {
      const brace = text.charCodeAt(start), before = start > 0 ? text.charCodeAt(start - 1) : 0;
      at = endOfRun(brace, start);
      const run = at - start;
      if (brace === SHUT) {
        if (run - depth >= 2) {
          let first = start;
          while (first > 0 && start - first < 60 && isNameSign(text.charCodeAt(first - 1))) first--;
          const word = text.slice(first, start), real = word ? this.same(word) : null;
          if (real) mend(word + '}}', real, 'is not opened. Write');
          else if (word) unopened = true;
        }
        depth = Math.max(0, depth - run);
        continue;
      }
      const stop = nextBrace(at);
      const closes = text.charCodeAt(stop) === SHUT ? endOfRun(SHUT, stop) - stop : 0;
      const inner = text.slice(at, stop);
      if (run >= 2 && closes >= 2) {
        depth += run - 2;
        at = stop + 2;
        const marker = `{{${inner}}}`;
        if (this.known.has(marker) || allowed.includes(marker) || seen.has(marker)) continue;
        const same = this.same(inner);
        if (same) { mend(marker, same, 'has to be written exactly as'); continue; }
        const real = this.near(inner);
        // Longer things with other signs in them are code or a template, and are meant to stay.
        const isPlain = before !== DOLLAR && inner.length <= 40 && Array.from(inner).every(sign => sign === ' ' || isNameSign(sign.charCodeAt(0)));
        if (!real && !isPlain) continue;
        seen.add(marker);
        wrong.push({ wrote: marker, meant: real });
        if (++unknown > 5) continue;
        said.push(`${marker} is not a marker of this scenario, so it stays as it is.${real ? ` Did you mean ${real}?` : ''}`);
        if (real) mends.push([marker, real]);
        continue;
      }
      // ${org} and /{org}/ are templates.
      const single = closes > 0 && (run > 1 || (before !== DOLLAR && before !== SLASH));
      const lone = !single ? null : run > 1 ? this.same(inner) : this.byName.get(inner.toLowerCase()) ?? null;
      if (lone) {
        const own = run === 1 && depth === 0 ? Math.min(closes, 2) : 1;   // in nested braces the second one closes the outer pair
        depth += run - Math.min(run, 2);
        at = stop + own;
        mend('{'.repeat(Math.min(run, 2)) + inner + '}'.repeat(own), lone, 'needs two braces on each side:');
        continue;
      }
      if (run >= 2) {
        const [, lead, word] = /^( *)([\p{Alphabetic}\p{M}\p{N}._-]*)/u.exec(inner)!;
        const name = word.replace(/^\.+|\.+$/g, ''), real = closes === 0 && name ? this.same(name) : null;
        if (real) {
          mend(`{{${lead}${name}`, real, 'is not closed. Write');
          depth += run - 2;
          continue;
        }
        if (name || !inner.trim()) unclosed = true;
      }
      depth += run;
    }

    const example = this.names[0]?.marker ?? '{{name}}';
    if (unknown > 5) said.push(`has ${unknown - 5} more like that, which are not markers of this scenario.`);
    // Code can open and close braces in pairs, so only what does not add up is worth a word.
    if (unclosed && depth > 0) said.push(`has {{ that is never closed. A marker looks like ${example}.`);
    if (unopened) said.push(`has }} without {{ before it. A marker looks like ${example}.`);
    return { said, mends, wrong };
  }
}
