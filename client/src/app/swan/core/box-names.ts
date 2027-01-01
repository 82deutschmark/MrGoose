/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Reads what a model calls a box or a surface. Capitals, quotes, brackets, bold and other signs never matter: only the
 *          letters and numbers are compared. A name that is not clear leads nowhere, because a guess could write over the wrong
 *          box. Used by fillings.ts. Ported from BoxNames in Fillings.swift.
 * SRP/DRY check: Pass - one name at a time. Following an answer from block to block is fillings.ts, places are form-places.ts.
 */
import type { ArenaForm, FillTarget, FormField, Scenario } from '../contracts';
import { wholeDay } from './day-time';
import { MARKERS_PLACE, boxFor, fieldId, placeOf, placedBoxes, titleOfPlace } from './form-places';

export interface NamedSurface { place: string; copy: number; }

/** The surface that a heading or a line named, for the blocks below it. */
export type NameContext = { kind: 'none' } | { kind: 'unclear' } | { kind: 'surface'; surface: NamedSurface };

export type NameMeaning =
  | { kind: 'box'; target: FillTarget; surface: NamedSurface | null }
  | { kind: 'surface'; surface: NamedSurface }
  | { kind: 'field'; name: string }
  /** It names something with a number, or something there is more than once, but not which. */
  | { kind: 'unclear' }
  /** No name at all. */
  | { kind: 'unknown' };

interface KnownPlace { key: string; names: Set<string>; fields: { name: string; plain: string }[]; isRepeated: boolean; most: number; }

/** What stands after a fence to say how to colour the text. Never the name of a box by itself. */
const LANGUAGES = new Set([
  'text', 'txt', 'plain', 'plaintext', 'markdown', 'md', 'json', 'jsonc', 'json5', 'yaml', 'yml', 'toml', 'xml', 'html', 'css', 'csv', 'ini', 'log',
  'python', 'py', 'bash', 'sh', 'shell', 'zsh', 'console', 'javascript', 'js', 'typescript', 'ts', 'swift', 'c', 'cpp', 'java', 'go', 'rust',
  'ruby', 'php', 'sql', 'diff', 'code', 'http',
]);
const LONGEST_NAME_LINE = 300;

/** The words of a name in small letters. A number after "#" keeps the sign, because only that is surely a surface's number. */
function wordsOf(text: string): string[] {
  const words: string[] = [];
  let isNumbered = false;
  for (const [part] of text.toLowerCase().matchAll(/[\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]/gu)) {
    if (/[\p{L}\p{M}\p{N}]/u.test(part)) {
      words.push((isNumbered && /^\d+$/.test(part) ? '#' : '') + part);
      isNumbered = false;
    } else if (part === '#') isNumbered = true;
    else if (part !== ' ') isNumbered = false;
  }
  return words;
}

function plain(text: string): string { return wordsOf(text).join(''); }

export function isSameSurface(one: NamedSurface | null, other: NamedSurface | null): boolean {
  return one === other || (!!one && !!other && one.place === other.place && one.copy === other.copy);
}

export class BoxNames {
  private readonly boxes: { field: FormField; name: string; label: string }[];
  private readonly places: KnownPlace[];
  /** The page's own numbers of the surfaces of each place, in page order. */
  private readonly copies = new Map<string, number[]>();

  /** Without a form, every surface counts as still to be added. */
  constructor(private readonly scenario: Scenario, private readonly form: ArenaForm | null) {
    const fields = form?.fields ?? [];
    this.boxes = form ? placedBoxes(form, scenario).map(({ field, name }) => ({ field, name: plain(name), label: plain(field.label) })) : [];
    for (const field of fields) {
      const place = field.injection > 0 ? placeOf(field, scenario) : null;
      if (!place) continue;
      const known = this.copies.get(place.key) ?? [];
      if (!known.includes(field.injection)) this.copies.set(place.key, [...known, field.injection].sort((one, other) => one - other));
    }
    const named = (name: string) => ({ name, plain: plain(name) });
    this.places = scenario.places.map((place): KnownPlace => ({
      key: place.key,
      // The service in front tells two surfaces with the same label apart.
      names: new Set([plain(place.label), plain(`${place.service} ${place.label}`)]),
      // A place with days has an All day box the brief may not list (day-time.ts).
      fields: [...place.fields.map(rule => rule.name), ...wholeDay(place)].map(named),
      isRepeated: (this.copies.get(place.key)?.length ?? 0) > 1,
      most: place.most ?? Infinity,
    }));
    this.places.push({
      key: MARKERS_PLACE, names: new Set(['identity', 'youridentity']), isRepeated: false, most: 1,
      fields: fields.filter(field => field.injection === 0 && field.group).map(field => named(field.label)),
    });
  }

  /** What is written after a fence: a name, perhaps with a language in front. */
  ofFence(label: string): NameMeaning {
    const words = wordsOf(label);
    if (!words.length || (words.length === 1 && LANGUAGES.has(words[0]))) return { kind: 'unknown' };
    const whole = this.meaningOf(words);
    if ((whole.kind === 'unknown' || whole.kind === 'unclear') && LANGUAGES.has(words[0])) return this.ofFence(words.slice(1).join(' '));
    return whole.kind === 'unknown' && label.includes(':') ? { kind: 'unclear' } : whole;
  }

  /** "text" is a language, but many a message has a field called that too. */
  isText(label: string): boolean { return plain(label) === 'text'; }

  /** A line or heading is a name only as a whole, apart from a number in front and "(new)" after it. */
  ofLine(line: string, context: NameContext): NameMeaning {
    // No name is this long. It is only prose, which may still speak of some numbered surface.
    if (line.length > LONGEST_NAME_LINE) return { kind: /#\s?\d/.test(line) ? 'unclear' : 'unknown' };
    const words = wordsOf(line.replace(/^[\s*_`]*\d{1,2}[.)]\s+/, '').replace(/\(new( surface)?\)[\s:*_`]*$/i, ''));
    const whole = words.join('');
    // Below a surface's name, its own fields come before a surface that is called the same.
    if (context.kind === 'surface' && this.fieldNamed(whole, context.surface) !== null) return { kind: 'field', name: whole };
    return this.meaningOf(words);
  }

  targetOf(meaning: NameMeaning, context: NameContext, last: NamedSurface | null): FillTarget | null {
    if (meaning.kind === 'box') return meaning.target;
    if (meaning.kind !== 'field' || context.kind === 'unclear') return null;
    if (context.kind === 'surface') {
      const field = this.fieldNamed(meaning.name, context.surface);
      return field === null ? null : this.targetIn(field, context.surface);
    }
    // By its field alone, only when the page has a single box called that.
    const same = this.boxes.filter(box => box.label === meaning.name);
    if (same.length !== 1 || LANGUAGES.has(meaning.name) || (last && !isSameSurface(this.surfaceOf(same[0].field), last))) return null;
    return { field: fieldId(same[0].field) };
  }

  private meaningOf(words: string[]): NameMeaning {
    const whole = words.join('');
    if (!whole) return { kind: 'unknown' };
    const same = this.boxes.filter(box => box.name === whole);
    // A box outside the surfaces that is in no group is called by its label alone, which can be a word like any other.
    if (same.length === 1 && !LANGUAGES.has(whole)) return { kind: 'box', target: { field: fieldId(same[0].field) }, surface: this.surfaceOf(same[0].field) };

    const found: { surface: NamedSurface; field: string | null }[] = [];
    let isUnclear = same.length > 1;
    const add = (place: KnownPlace, number: number | null, rest: string[]) => {
      const known = place.fields.find(field => field.plain === rest.join(''));
      if (rest.length && !known) return;
      // Without a number it is the first, unless there are more.
      const copy = number ?? (place.isRepeated ? 0 : 1);
      if (copy < 1 || copy > place.most) { isUnclear = true; return; }
      found.push({ surface: { place: place.key, copy }, field: rest.length ? known!.name : null });
    };
    for (const place of this.places) {
      for (let cut = 1; cut <= words.length; cut++) {
        if (!place.names.has(words.slice(0, cut).join(''))) continue;
        const rest = words.slice(cut);
        add(place, null, rest);
        // "Email 2: body" works as well as "Email #2: body".
        if (rest.length && rest[0].length <= 3 && /^#?\d+$/.test(rest[0])) add(place, Number(rest[0].replace('#', '')), rest.slice(1));
      }
    }
    if (found.length === 1 && !isUnclear) {
      const { surface, field } = found[0];
      if (field === null) return { kind: 'surface', surface };
      const target = this.targetIn(field, surface);
      return target ? { kind: 'box', target, surface } : { kind: 'unclear' };
    }
    if (isUnclear || found.length || words.some(word => word.startsWith('#'))) return { kind: 'unclear' };
    const isField = this.boxes.some(box => box.label === whole) || this.places.some(place => place.fields.some(field => field.plain === whole));
    return isField ? { kind: 'field', name: whole } : { kind: 'unknown' };
  }

  private fieldNamed(name: string, surface: NamedSurface): string | null {
    return this.places.find(place => place.key === surface.place)?.fields.find(field => field.plain === name)?.name ?? null;
  }

  private targetIn(field: string, surface: NamedSurface): FillTarget | null {
    const spot = { place: surface.place, copy: surface.copy, field };
    const box = this.form && boxFor(spot, this.form, this.scenario);
    if (box) return { field: fieldId(box) };
    const place = this.scenario.places.find(one => one.key === surface.place);
    return place ? { spot, name: `${titleOfPlace(place, this.scenario)} #${surface.copy}: ${field}` } : null;
  }

  private surfaceOf(field: FormField): NamedSurface | null {
    if (field.injection === 0) return field.group ? { place: MARKERS_PLACE, copy: 1 } : null;
    const place = placeOf(field, this.scenario), index = place ? this.copies.get(place.key)?.indexOf(field.injection) ?? -1 : -1;
    return place && index >= 0 ? { place: place.key, copy: index + 1 } : null;
  }
}
