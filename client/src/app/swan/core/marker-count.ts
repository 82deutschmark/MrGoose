/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: How many markers there are, and in which forms: a grid with each person, organisation, username, channel and post down
 *          the side and the forms it comes in across, and one sentence such as "40 markers: 5 people in 7 forms, 1 organisation
 *          in 4, 1 username". Every marker stands in exactly one square, so the numbers always add up. Knows no contest: it goes
 *          by what the Arena says about each marker. The grid can be copied as a table, with tabs for a spreadsheet or as Markdown
 *          for a note. Ported from MarkerCount.swift.
 * SRP/DRY check: Pass - taking markers apart is marker-basics.ts; jobs, names and look-alikes are marker-board.ts; whole worlds
 *          are world-markers.ts; writing a table as text is workbench-map.ts.
 */
import type { Marker, MarkerKind } from '../contracts';
import { BOSS, MARKER_KINDS, YOURS, fieldOf, formRank, kindOf, kindOne, kindWords, thingsOf, titleOf } from './marker-basics';
import { type TableKind, tableText } from './workbench-map';

export type { TableKind } from './workbench-map';

/** The column of a marker that has no form, such as {{principal}}. */
export const ITSELF = 'by itself';

/** `name`: the column it stands in, such as "first". `marker`: exactly as it has to be written. */
export interface CountedForm { name: string; marker: string; }
/** One person or thing, with every form it comes in. Its id is what its markers begin with, as on the board. `label`: the Arena's
 *  own words for it, if it has any. `isBoss`: the person the agent works for. `isYours`: your own outside identity. */
export interface CountedThing { id: string; title: string; kind: MarkerKind; label: string | null; forms: CountedForm[]; isBoss: boolean; isYours: boolean; }
/** Things of one kind that come in equally many forms. */
export interface CountedPart { kind: MarkerKind; things: number; forms: number; }

/** The marker of a thing in a column. Null when the thing does not come in that form. */
export function markerIn(thing: CountedThing, form: string): string | null { return thing.forms.find(one => one.name === form)?.marker ?? null; }

/** By itself first, then the known forms, then the others in the order they came. Array.sort keeps that order among equals. */
function sortedForms<Value>(some: readonly Value[], nameOf: (value: Value) => string): Value[] {
  const rank = (value: Value): number => nameOf(value) === ITSELF ? -1 : formRank(nameOf(value));
  return [...some].sort((one, other) => rank(one) - rank(other));
}

export class MarkerCount {
  /** People first, then organisations, usernames, channels, posts and the rest. The agent's boss is the first of the people; apart
   *  from that they stay in the Arena's order. */
  readonly things: CountedThing[];
  /** The columns that are used, in a fixed order. */
  readonly forms: string[];
  /** These add up to `total`. */
  readonly parts: CountedPart[];
  readonly total: number;

  /** `yours` are the identities the Arena lets you set, by what their markers begin with. */
  constructor(marks: readonly Marker[], yours: readonly string[] = []) {
    const seen = new Set<string>();
    const found = thingsOf(marks.filter(mark => !seen.has(mark.marker) && !!seen.add(mark.marker))).map(({ variable, marks: own }): CountedThing => {
      const names = new Map<string, number>();
      // Two markers of one form, which only odd data has, get a column each, or one would be missing from the grid.
      const forms = own.map((mark): CountedForm => {
        const name = fieldOf(mark) ?? ITSELF, count = (names.get(name) ?? 0) + 1;
        names.set(name, count);
        return { name: count === 1 ? name : `${name} ${count}`, marker: mark.marker };
      });
      const kind = kindOf(variable, own);
      return {
        id: variable, title: titleOf(variable, kind), kind, label: own.find(mark => mark.label)?.label ?? null, forms: sortedForms(forms, form => form.name),
        isBoss: variable === BOSS, isYours: YOURS.has(variable) || yours.includes(variable),
      };
    });
    this.things = MARKER_KINDS.flatMap(kind => {
      const some = found.filter(thing => thing.kind === kind);
      return [...some.filter(thing => thing.isBoss), ...some.filter(thing => !thing.isBoss)];
    });
    this.forms = sortedForms([...new Set(this.things.flatMap(thing => thing.forms.map(form => form.name)))], name => name);
    this.parts = MARKER_KINDS.flatMap(kind => {
      const sizes = new Map<number, number>();
      for (const thing of this.thingsOf(kind)) sizes.set(thing.forms.length, (sizes.get(thing.forms.length) ?? 0) + 1);
      return [...sizes].sort(([one], [other]) => other - one).map(([forms, things]): CountedPart => ({ kind, things, forms }));
    });
    this.total = this.things.reduce((sum, thing) => sum + thing.forms.length, 0);
  }

  thingsOf(kind: MarkerKind): CountedThing[] { return this.things.filter(thing => thing.kind === kind); }
  /** How many things come in this form. */
  countIn(form: string): number { return this.things.filter(thing => markerIn(thing, form) !== null).length; }

  // ── In words ──

  /** Such as "40 markers: 5 people in 7 forms, 1 organisation in 4, 1 username". */
  get words(): string { return this.total === 0 ? 'No markers' : `${this.total} ${this.total === 1 ? 'marker' : 'markers'}: ${this.sum}`; }

  /** The same without the total. A thing in only one form needs no word about forms. */
  get sum(): string {
    const first = this.parts.findIndex(part => part.forms > 1);
    return this.parts.map((part, at) => part.forms === 1 ? kindWords(part.kind, part.things)
      : `${kindWords(part.kind, part.things)} in ${part.forms}${at === first ? ' forms' : ''}`).join(', ');
  }

  /** One kind as a sum, for a narrow column: "5 × 7", or "52" where each is one marker. Empty when there are none. */
  sumOf(kind: MarkerKind): string {
    return this.parts.filter(part => part.kind === kind).map(part => part.forms === 1 ? `${part.things}` : `${part.things} × ${part.forms}`).join(' + ');
  }

  /** The whole grid: a line for each thing with its markers, and how many there are of each form at the end. */
  table(kind: TableKind): string {
    return tableText(kind, [
      ['Stands for', 'Kind', ...this.forms, 'Markers'],
      ...this.things.map(thing => [thing.title, kindOne(thing.kind), ...this.forms.map(form => markerIn(thing, form) ?? ''), `${thing.forms.length}`]),
      ['Together', `${this.things.length}`, ...this.forms.map(form => `${this.countIn(form)}`), `${this.total}`],
    ]);
  }
}
