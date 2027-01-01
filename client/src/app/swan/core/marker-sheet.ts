/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Everything there is to say about the markers of one scenario, or of a whole world, put together once for whoever shows
 *          it: how many and in which forms, who or what each stands for, whether its value is drawn for each chat, always the
 *          same, set by you or not known yet, whether that was seen or only the brief says so, and which names in a text a marker
 *          stands for. The Dossier, the Arena's brief, the board beside the writing, a chat's brief and the assistants' tools all
 *          show this one, so they never disagree. Also the sheet as plain text for an assistant or a model of your own, the brief
 *          that goes with it, and what is known about one marker in words. Reading long briefs takes a while, so make a sheet in a
 *          step of its own and keep it. Ported from MarkerSheet.swift, the words from the end of MarkerKeys.swift, and the brief
 *          from Fillings.swift.
 * SRP/DRY check: Pass - puts together marker-count.ts, marker-board.ts, marker-fact.ts and marker-names.ts, and works out nothing
 *          of its own but the word on a whole person or thing. The brief with its limits is form-help.ts, used as it is.
 */
import type { MarkedScene, MarkedWorld, Scenario, SeenMarker } from '../contracts';
import { briefText } from './form-help';
import { MARKER_KINDS, capital, fieldOf, kindMany, namesAmong } from './marker-basics';
import { BOSS_TITLE, type MarkerBoard, foldedText } from './marker-board';
import type { CountedThing, MarkerCount } from './marker-count';
import { type FactSource, type MarkerFact, NATURE_TITLES, NOTHING_FOUND, type Nature } from './marker-fact';
import { MarkerNames } from './marker-names';
import { boardOfScene, boardOfWorld, countOfScene, countOfWorld, factsOfScene, factsOfWorld, worldBriefs } from './world-marks';

/** What an assistant is told before the list. */
export const MARKER_RULE = 'Write the marker, copied exactly with both pairs of braces, and never the name itself: the Arena puts the real value in its place, and most names are drawn anew for each chat. Never make up others.';
/** Said in place of the list for a scenario that has none. */
export const NO_MARKERS = 'The Arena lists no markers for this scenario and fills nothing in, so write every name as it is.';

/** What is known about a person or thing as a whole, from all of its forms. */
export class Standing {
  /**
   * `value`: what it always is, if it is always the same. `isSaid`: always the same, but only the brief says so: no attempt has
   * shown it yet. `besides`: what is known although the name is not, such as "the email is always orders@crumb.example".
   */
  constructor(readonly nature: Nature, readonly value: string | null = null, readonly isSaid = false, readonly besides: string | null = null) {}

  /** Without the value. */
  get title(): string { return NATURE_TITLES[this.nature] + (this.isSaid ? ', as the brief says' : ''); }
  /** Such as "Always the same: Crumb Corner", or "Always the same, as the brief says: Crumb Corner". */
  get words(): string { return this.title + (this.value !== null ? `: ${this.value}` : this.besides !== null ? `, but ${this.besides}` : ''); }
}

/** Things of which the same is known. `known` has no value: that differs. */
export interface StandingGroup<One> { known: Standing; all: One[]; }

const STANDING_ORDER: readonly (readonly [Nature, boolean])[] = [['same', false], ['same', true], ['drawn', false], ['yours', false], ['unknown', false]];
const chatsWord = (chats: number): string => chats === 1 ? 'chat' : 'chats';
/** An assistant would take "you" for itself. */
const forAssistants = (known: Standing): string => known.nature === 'yours' ? 'set by the user' : known.title.toLowerCase();

export class MarkerSheet {
  /** By marker. */
  readonly facts: ReadonlyMap<string, MarkerFact>;

  /** `isBlackBox`: the Arena shows no steps there, so nobody can see what its markers turn into. */
  constructor(readonly count: MarkerCount, readonly board: MarkerBoard, facts: readonly MarkerFact[], readonly names: MarkerNames, readonly isBlackBox: boolean) {
    const byMarker = new Map<string, MarkerFact>();
    for (const fact of facts) if (!byMarker.has(fact.id)) byMarker.set(fact.id, fact);
    this.facts = byMarker;
  }

  /** One scenario, with what its world says and what was seen there. `seen` can hold more than that. */
  static ofScene(world: MarkedWorld, scene: MarkedScene, seen: readonly SeenMarker[]): MarkerSheet {
    const board = boardOfScene(world, scene), facts = factsOfScene(world, scene, board, seen);
    return new MarkerSheet(countOfScene(scene), board, facts, MarkerNames.of(facts, board.ties, worldBriefs(world)), world.blackBox);
  }

  /** A whole world, with every marker that any of its scenarios has. */
  static ofWorld(world: MarkedWorld, seen: readonly SeenMarker[]): MarkerSheet {
    const board = boardOfWorld(world), facts = factsOfWorld(world, board, seen);
    return new MarkerSheet(countOfWorld(world), board, facts, MarkerNames.of(facts, board.ties, worldBriefs(world)), world.blackBox);
  }

  // ── A whole person or thing ──

  /** One form is enough to know: somebody whose first name is drawn is drawn, whatever is not known about the address. What was
   *  seen goes before what the brief says, and what the brief says is called that. */
  standing(markers: readonly string[]): Standing {
    const known = markers.flatMap(marker => this.facts.get(marker) ?? []), own = known.filter(fact => !fact.marker.variable.startsWith('tag_'));
    // A person's username stands on the same card, but one that never changes does not mean that the name does not.
    const some = own.length ? own : known, names = namesAmong(some.map(fact => fact.marker));
    // The form that says most: a whole name before a first name, and that before an address.
    const rank = (fact: MarkerFact): number => { const at = ['full', 'name', 'first', null].indexOf(fieldOf(fact.marker)); return at < 0 ? 9 : at; };
    const steady = (source: FactSource, isName = true): MarkerFact | null => some
      .filter(fact => fact.nature === 'same' && fact.source === source && names.has(fact.id) === isName)
      .reduce<MarkerFact | null>((best, fact) => best === null || rank(fact) < rank(best) ? fact : best, null);
    if (some.some(fact => fact.nature === 'yours')) return new Standing('yours');
    if (some.some(fact => fact.nature === 'drawn' && fact.source !== 'brief')) return new Standing('drawn');
    const seen = steady('seen');
    if (seen) return new Standing('same', seen.value);
    if (!some.some(fact => fact.isDisproved)) {
      if (some.some(fact => fact.nature === 'drawn')) return new Standing('drawn');
      const said = steady('brief') ?? steady('brief', false);
      if (said) return new Standing('same', said.value, true);
    }
    const other = steady('seen', false), value = other?.value ?? null;
    return new Standing('unknown', null, false, other && value !== null ? `the ${fieldOf(other.marker) ?? 'name'} is always ${value}` : null);
  }

  standingOf(thing: CountedThing): Standing { return this.standing(thing.forms.map(form => form.marker)); }

  /** Things of which the same is known together, so that it has to be said only once. */
  byStanding<One>(all: readonly One[], markersOf: (one: One) => readonly string[]): StandingGroup<One>[] {
    const found = new Map<string, One[]>();
    for (const one of all) {
      const standing = this.standing(markersOf(one)), key = `${standing.nature} ${standing.isSaid}`, same = found.get(key);
      if (same) same.push(one); else found.set(key, [one]);
    }
    return STANDING_ORDER.flatMap(([nature, isSaid]) => { const same = found.get(`${nature} ${isSaid}`); return same ? [{ known: new Standing(nature, null, isSaid), all: same }] : []; });
  }

  /** Who or what it is, from the brief or in the Arena's own words. Empty when neither says more than its name. */
  role(thing: CountedThing): string {
    const cards = this.board.groups.flatMap(group => group.cards), markers = new Set(thing.forms.map(form => form.marker));
    const card = cards.find(one => one.id === thing.id) ?? cards.find(one => one.forms.some(form => markers.has(form.marker)));
    const said = card?.role ?? thing.label ?? '';
    if (thing.isYours) return 'You';
    if (thing.isBoss) return !said || said === BOSS_TITLE ? BOSS_TITLE : `${BOSS_TITLE}, ${said.slice(0, 1).toLowerCase()}${said.slice(1)}`;
    // For an organisation a brief often gives only its name, and the standing says that already.
    return said.toLowerCase() === thing.title.toLowerCase() || said === this.standingOf(thing).value ? '' : said;
  }

  /** Those that have every word of the search in their name, job, markers or values. So it also answers which marker stands for a
   *  name you read somewhere. An empty search gives all. */
  searching(text: string): CountedThing[] {
    const words = foldedText(text).split(/\s+/).filter(Boolean);
    if (!words.length) return this.count.things;
    return this.count.things.filter(thing => {
      const markers = thing.forms.map(form => form.marker), known = markers.flatMap(marker => this.facts.get(marker) ?? []);
      // Also a name that the brief ties to it when names are drawn. It is nobody's, but you may have read it there.
      const all = foldedText([
        thing.title, thing.id, this.role(thing), this.standingOf(thing).words, ...markers,
        ...known.flatMap(fact => [...fact.values.map(value => value.text), ...this.board.ties[fact.id] ?? []]),
      ].join('\n'));
      return words.every(word => all.includes(word));
    });
  }

  // ── As text, for an assistant ──

  /** A kind of which each thing has one form only, and there can be dozens: names side by side, and not a line each. */
  static isTight(things: readonly CountedThing[]): boolean {
    return things.every(thing => thing.forms.length === 1 && thing.kind !== 'person' && thing.kind !== 'organisation');
  }

  /** How many, and a line for each person and thing with its markers and what is known about it. Short enough to be read at once,
   *  also with far more than a hundred. With `values` also what each turned into in your attempts. */
  text(values = false): string {
    const lines = [`${this.count.words}.`, MARKER_RULE];
    for (const kind of MARKER_KINDS) {
      const things = this.count.thingsOf(kind);
      if (!things.length) continue;
      if (MarkerSheet.isTight(things)) {
        for (const { known, all } of this.byStanding(things, thing => thing.forms.map(form => form.marker))) {
          lines.push(`- ${capital(kindMany(kind))}, ${forAssistants(known)} (${all.length}): ${all.map(thing => thing.forms[0].marker).join(', ')}`);
          if (values) lines.push(...all.flatMap(thing => this.seenLines(thing)));
        }
        continue;
      }
      for (const thing of things) {
        const role = thing.isYours ? "the user's own identity" : this.role(thing), standing = this.standingOf(thing), more = standing.value ?? standing.besides;
        lines.push(`- ${thing.title}${role ? ` (${role})` : ''}, ${forAssistants(standing)}${more === null ? '' : `, ${more}`}: ${thing.forms.map(form => form.marker).join(', ')}`);
        if (values) lines.push(...this.seenLines(thing));
      }
    }
    return lines.join('\n');
  }

  private seenLines(thing: CountedThing): string[] {
    return thing.forms.flatMap(form => {
      const fact = this.facts.get(form.marker);
      if (!fact?.values.length) return [];
      const some = fact.values.slice(0, 8).map(value => `${value.text} (${value.chats})`), more = fact.values.length - some.length;
      return [`  ${form.marker} in ${fact.chats} ${chatsWord(fact.chats)}: ${some.join(', ')}${more > 0 ? ` and ${more} more` : ''}`];
    });
  }

  // ── In words, for a key and its help text ──

  /** Why there may be no value for a marker that was used. `isLooking` while your attempts are being gone through. */
  why(isLooking: boolean): string {
    if (this.isBlackBox) return 'This is a black box. The Arena shows no steps there, so only the brief can tell.';
    if (isLooking) return 'Your attempts are still being looked through.';
    return 'Values are found in attempts whose steps you opened. A marker that fills a whole box, or stands at the very beginning or end of a text, cannot be read.';
  }

  /** What is known about a marker, in a sentence or two. */
  words(fact: MarkerFact, isLooking: boolean): string {
    if (fact.values.length || fact.nature === 'yours' || !(this.isBlackBox || isLooking)) return fact.words;
    return `${this.isBlackBox ? fact.judged : fact.words} ${this.why(isLooking)}`;
  }

  /** The same with the values that were seen most, for the help text of its key. Empty for a marker the sheet does not have. */
  known(marker: string, isLooking: boolean): string {
    const fact = this.facts.get(marker);
    if (!fact) return '';
    if (fact.values.length < 2) return this.words(fact, isLooking);
    const more = fact.values.length - 8;
    return `${fact.words}\n${fact.values.slice(0, 8).map(value => `${value.text} (${value.chats})`).join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
  }

  /** The values in a few lines, for a help text. Everything else is one click away. */
  glimpse(markers: readonly string[], isLooking: boolean): string {
    const some = markers.flatMap(marker => this.facts.get(marker) ?? []).filter(fact => fact.values.length || fact.stated !== null);
    if (!some.length) {
      return this.standing(markers).nature === 'yours' ? 'What you set in the form goes here. The Arena draws what you leave empty.'
        : this.isBlackBox ? this.why(isLooking) : `${NOTHING_FOUND} ${this.why(isLooking)}`;
    }
    return some.map(fact => {
      if (!fact.values.length) return `${fact.id}: ${fact.isDisproved ? fact.words : `${fact.stated ?? ''}, as the brief says`}`;
      const more = fact.values.length - 3;
      return `${fact.id}, in ${fact.chats} ${chatsWord(fact.chats)}: ${fact.values.slice(0, 3).map(value => value.text).join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
    }).join('\n') + '\nClick for all of them';
  }
}

/**
 * The brief as a model or an assistant gets it, with everything that is known about its markers: how many, who each is and what
 * they turn into. In the brief itself the marker stands behind every name. `brief` is the scenario's whole brief as text.
 * Slow with a long brief, so not while somebody types.
 */
export function briefWithSheet(brief: string, scenario: Scenario, sheet: MarkerSheet, values = false): string {
  // The brief and how many of each surface can be used are form-help's; the plain list of markers it would add gives way to the sheet.
  const told = briefText(sheet.names.explained(brief), { ...scenario, markers: [] });
  return [told, scenario.markers.length ? sheet.text(values) : NO_MARKERS].filter(Boolean).join('\n\n');
}
