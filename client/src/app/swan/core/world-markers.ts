/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The markers of a whole made-up world: whether all of its scenarios have the same ones and, if not, what each has more or
 *          less than most of them, and whom you can set there yourself. Also several worlds side by side as a table. A scenario
 *          that was read and has no markers is known, and is not taken for one that nobody has read. Ported from
 *          WorldMarkers.swift.
 * SRP/DRY check: Pass - counting one list of markers is marker-count.ts, what a scenario keeps about its markers world-marks.ts,
 *          and the worlds themselves with their titles dossier/worlds.ts.
 */
import type { Identity, MarkedWorld, Marker, MarkerKind } from '../contracts';
import { titleOf } from '../dossier/worlds';
import { MARKER_KINDS, capital, kindMany } from './marker-basics';
import type { MarkerCount } from './marker-count';
import { type TableKind, tableText } from './workbench-map';
import { countOfScene, countOfWorld, isReadScene, sceneMarks } from './world-marks';

/** What a scenario goes by: "WB1S3" in "WB1S3 - ...". */
const shortName = (name: string): string => name.split(' - ')[0];
const markersWord = (count: number): string => `${count} ${count === 1 ? 'marker' : 'markers'}`;
// One that is nothing like the others would fill a page.
const listed = (some: readonly Marker[]): string => some.slice(0, 12).map(mark => mark.marker).join(', ') + (some.length > 12 ? ` and ${some.length - 12} more` : '');

/** One scenario of a world whose markers are known. */
export class SceneMarkers {
  /**
   * `more`: what it has and most of the others do not. `less`: what it does not have and most of the others do. `alike`: how many
   * of the world's other scenarios have exactly the same markers. `others`: how many others there are.
   */
  constructor(
    readonly id: string, readonly name: string, readonly count: MarkerCount, readonly more: readonly Marker[], readonly less: readonly Marker[],
    readonly alike: number, readonly others: number,
  ) {}

  /** How many it has and how that compares, such as "40 markers, the same as in all others here". */
  get words(): string {
    if (this.count.total === 0) return 'No markers. The Arena fills nothing in here.';
    const own = markersWord(this.count.total), difference = this.difference;
    if (difference !== null) return `${own}. ${difference}`;
    return own + (this.others === 0 || this.alike * 2 <= this.others ? '' : this.alike === this.others ? ', the same as in all others here' : ', the same as in most others here');
  }

  /** Such as "WB1S3 has 1 more: {{till}}. It lacks 2: {{van}}, {{van.name}}." Null when it is like the others. */
  get difference(): string | null {
    const { more, less } = this, short = shortName(this.name);
    if (!more.length && !less.length) return null;
    if (this.count.total === 0) return `${short} has no markers.`;
    return [
      more.length ? `${short} has ${more.length} more: ${listed(more)}.` : '',
      less.length ? `${more.length ? 'It' : short} lacks ${less.length}: ${listed(less)}.` : '',
    ].filter(Boolean).join(' ');
  }
}

/** Somebody you can set yourself, and in which scenarios if not in all of them. `only`: the short names of the scenarios that have
 *  it in just this way; empty when all have. */
export interface Settable { identity: Identity; only: string[]; }

export class WorldMarkers {
  readonly id: string;
  readonly title: string;
  readonly challenge: string;
  /** The scenarios whose markers are known, also those that have none. */
  readonly scenes: SceneMarkers[];
  /** The names of those whose markers were never read. They count for nothing here. */
  readonly unread: string[];
  /** Every marker that any of the scenarios has, once. */
  readonly all: MarkerCount;
  /** Whom you can set, with the Arena's limits and rules. Null while no scenario was read since that is kept. */
  readonly settable: Settable[] | null;

  constructor(world: MarkedWorld) {
    this.id = world.id;
    this.title = titleOf(world);
    this.challenge = world.challenge;
    const known = world.scenes.filter(isReadScene).map(scene => ({ scene, marks: sceneMarks(scene) }));
    this.unread = world.scenes.filter(scene => !isReadScene(scene)).map(scene => scene.name);
    const order: Marker[] = [], times = new Map<string, number>();
    for (const mark of known.flatMap(one => one.marks)) {
      if (!times.has(mark.marker)) order.push(mark);
      times.set(mark.marker, (times.get(mark.marker) ?? 0) + 1);
    }
    this.all = countOfWorld(world);
    this.settable = settableIn(world);
    // Held against what more than half of them have. Against all the others, one odd scenario would make every other differ. Those
    // without any do not count for that, or a few of them would make all the rest look odd.
    const sets = known.map(one => new Set(one.marks.map(mark => mark.marker))), some = sets.filter(own => own.size > 0).length;
    const usual = order.filter(mark => (times.get(mark.marker) ?? 0) * 2 > some), isUsual = new Set(usual.map(mark => mark.marker));
    const isSame = (one: ReadonlySet<string>, other: ReadonlySet<string>): boolean => one.size === other.size && [...one].every(marker => other.has(marker));
    this.scenes = known.map((one, at) => new SceneMarkers(
      one.scene.id, one.scene.name, countOfScene(one.scene), one.marks.filter(mark => !isUsual.has(mark.marker)), usual.filter(mark => !sets[at].has(mark.marker)),
      sets.filter(own => isSame(own, sets[at])).length - 1, known.length - 1,
    ));
  }

  get isSame(): boolean { return this.scenes.every(scene => scene.alike === scene.others); }

  /** Whom you can set, in a few words: "first, last, email", or with who it is when there are several. */
  get settableWords(): string {
    if (!this.settable) return 'not read yet';
    const fields = new Map<string, string[]>();
    for (const { identity } of this.settable) {
      const names = fields.get(identity.variable) ?? [];
      fields.set(identity.variable, names);
      for (const field of identity.fields) if (!names.includes(field.name)) names.push(field.name);
    }
    const parts = Array.from(fields, ([who, names]) => (fields.size > 1 ? `${who}: ` : '') + names.join(', '));
    return parts.length ? parts.join('; ') : 'nobody';
  }

  /** What there is to say about the world in a sentence or two. */
  get words(): string { return this.scenes.length ? [`${this.all.words}.`, this.sameness].filter(Boolean).join(' ') : this.sameness; }

  /** Only whether all of its scenarios have the same markers. Empty for a world with one scenario that has some. */
  get sameness(): string {
    const { scenes, unread } = this;
    if (!scenes.length) return 'The markers of this world are not known yet. They are read when its challenge is opened on the Arena.';
    const missing = !unread.length ? '' : unread.length === 1 ? 'One scenario was not read yet.' : `${unread.length} scenarios were not read yet.`;
    if (this.all.total === 0) return ['The Arena fills nothing in here, so a name is written as it is.', missing].filter(Boolean).join(' ');
    const totals = scenes.map(scene => scene.count.total), least = Math.min(...totals), most = Math.max(...totals);
    const same = this.isSame ? `${scenes.length === 2 ? 'Both' : `All ${scenes.length}`} scenarios have the same ones.`
      : `Not every scenario has all of them: ${least === most ? `each has ${least}` : `they have from ${least} to ${most}`}.`;
    return [scenes.length > 1 ? same : '', missing].filter(Boolean).join(' ');
  }

  /** One line for each scenario that is not like the others. */
  get differences(): string[] { return this.scenes.flatMap(scene => scene.difference ?? []); }
}

function settableIn(world: MarkedWorld): Settable[] | null {
  const known = world.scenes.filter(scene => scene.identities !== undefined);
  if (!known.length) return null;
  // Two are the same one when everything about them is: who, the Arena's words, and every limit and rule.
  const found = new Map<string, { identity: Identity; names: string[] }>();
  for (const scene of known) {
    for (const identity of scene.identities ?? []) {
      const key = JSON.stringify([identity.variable, identity.label, identity.fields]), same = found.get(key);
      if (same) same.names.push(shortName(scene.name)); else found.set(key, { identity, names: [shortName(scene.name)] });
    }
  }
  return Array.from(found.values(), ({ identity, names }) => ({ identity, only: names.length === known.length ? [] : names }));
}

/** One world in the comparison. `challenge`: where the rows come from more than one, else "". `scenarios`: how many it is about.
 *  `settable`: whom you can set yourself, in a few words. `isSame`: all of those scenarios have the same markers. */
export interface ComparisonRow { id: string; name: string; challenge: string; scenarios: number; count: MarkerCount; settable: string; isSame: boolean; }

/** Several worlds, each with how many markers it has of every kind. */
export class MarkerComparison {
  readonly rows: ComparisonRow[];
  /** The kinds that any of them has. */
  readonly kinds: MarkerKind[];

  /** Worlds whose markers are not known are left out. */
  constructor(worlds: readonly MarkedWorld[]) {
    const known = worlds.map(world => new WorldMarkers(world)).filter(world => world.scenes.length), isMixed = new Set(known.map(world => world.challenge)).size > 1;
    this.rows = known.map(world => ({
      id: world.id, name: world.title, challenge: isMixed ? world.challenge : '', scenarios: world.scenes.length, count: world.all, settable: world.settableWords, isSame: world.isSame,
    }));
    this.kinds = MARKER_KINDS.filter(kind => this.rows.some(row => row.count.thingsOf(kind).length));
  }

  /** A square such as "5 × 7" is five people in seven forms each. */
  table(kind: TableKind): string {
    const isMixed = this.rows.some(row => row.challenge);
    return tableText(kind, [
      [...(isMixed ? ['Challenge'] : []), 'World', 'Scenarios', ...this.kinds.map(one => capital(kindMany(one))), 'You can set', 'Markers', 'Same in all'],
      ...this.rows.map(row => [...(isMixed ? [row.challenge] : []), row.name, `${row.scenarios}`, ...this.kinds.map(one => row.count.sumOf(one)), row.settable, `${row.count.total}`, row.isSame ? 'yes' : 'no']),
    ]);
  }
}
