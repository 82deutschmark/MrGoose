/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What is known about the value of each marker of a scenario or a world: drawn anew for each chat, always the same, set by
 *          you, or not known yet, with how many chats and how many values it was seen in. What was seen in your own attempts goes
 *          before what the brief says, all forms of one person or thing are judged together, and what only the brief says is
 *          called that: a name said to be fixed when it is not is worse than one that is not known. Ported from MarkerFact.swift.
 * SRP/DRY check: Pass - finding values is marker-reader.ts and marker-values.ts, reading the brief is marker-board.ts, which
 *          identities can be set comes from the Arena with the scenario. The same for a whole world is world-marks.ts.
 */
import type { Identity, Marker, SeenMarker } from '../contracts';
import type { MarkerBoard } from './marker-board';
import { YOURS, fieldOf, namesAmong, partsOfName, thingsOf } from './marker-basics';

export type Nature = 'drawn' | 'same' | 'yours' | 'unknown';
/** In the order they are shown. */
export const NATURES: readonly Nature[] = ['drawn', 'same', 'yours', 'unknown'];
export const NATURE_TITLES: Readonly<Record<Nature, string>> = {
  drawn: 'Drawn for each chat', same: 'Always the same', yours: 'Set by you', unknown: 'Not known yet',
};
/**
 * What it is known from.
 *   seen       this very marker, in enough of your attempts
 *   otherForm  another form of the same person or thing: somebody whose first name is drawn has a drawn last name too
 *   brief      only the brief says so; no attempt has shown it yet
 */
export type FactSource = 'seen' | 'otherForm' | 'brief';
export interface SeenValue { text: string; chats: number; }

/** One value in this many chats is no accident any more. */
export const ENOUGH = 5;
/** Not that it was never used: a marker that fills a whole box can be in many attempts, and nobody can read it there. */
export const NOTHING_FOUND = 'No value found yet.';

export class MarkerFact {
  /**
   * `values`: every value that was seen, the one from most chats first. `chats`: in how many chats it was seen. `stated`: the value
   * the brief gives, if it gives one. `source` means nothing for one that you set or that is not known.
   */
  constructor(
    readonly marker: Marker, readonly nature: Nature, readonly values: readonly SeenValue[], readonly chats: number,
    readonly stated: string | null, readonly source: FactSource = 'seen',
  ) {}

  get id(): string { return this.marker.marker; }
  /** The value it always has. Null for every other marker. */
  get value(): string | null { return this.nature === 'same' ? this.values[0]?.text ?? this.stated : null; }
  /** The brief gives a value, and what was seen of this person or thing is another. */
  get isDisproved(): boolean { return this.nature === 'unknown' && this.stated !== null; }

  /** In a sentence or two, such as "Drawn for each chat. Seen in 12 chats, with 9 values." */
  get words(): string { return `${this.judged} ${this.found}`; }

  /** What it is, and from what that is known. */
  get judged(): string {
    switch (this.nature) {
      case 'drawn': return this.source === 'seen' ? 'Drawn for each chat.' : this.source === 'brief' ? 'Drawn for each chat, as the brief says.' : 'Drawn for each chat, as another of its forms was.';
      case 'same': return `Always ${this.value ?? 'the same'}${this.source === 'brief' ? ', as the brief says' : ''}.`;
      case 'yours': return 'Set by you.';
      case 'unknown': return 'Not known yet.';
    }
  }

  /** What your attempts showed of it, and how that goes with the brief. */
  get found(): string {
    if (this.nature === 'yours') return 'The Arena draws what you leave empty.';
    const { values, stated, chats } = this, seen = `Seen in ${chats} ${chats === 1 ? 'chat' : 'chats'}`;
    // One that was read wrongly must not turn all of it around, but it is not kept quiet either.
    if (this.nature === 'same' && values.length > 1) return `${seen}, in ${chats - values[0].chats} of them with another value.`;
    if (this.nature === 'unknown' && values.length) {
      const brief = stated === null ? '' : stated === values[0].text ? ' The brief says so too, but another of its forms was something else.' : ` The brief says ${stated}.`;
      return `${seen}, as ${values[0].text}.${brief}`;
    }
    if (this.nature === 'unknown') return NOTHING_FOUND + (stated === null ? '' : ` The brief says ${stated}, but another of its forms was something else.`);
    return chats === 0 ? NOTHING_FOUND : `${seen}${values.length > 1 ? `, with ${values.length} values` : ''}.`;
  }
}

// ── Judging ──

/** How one marker was seen. */
class Sight {
  readonly values: SeenValue[];
  readonly chats: number;

  constructor(found: readonly string[]) {
    const counts = new Map<string, number>();
    for (const text of found) counts.set(text, (counts.get(text) ?? 0) + 1);
    this.values = Array.from(counts, ([text, chats]) => ({ text, chats })).sort((one, other) => other.chats - one.chats || (one.text < other.text ? -1 : one.text > other.text ? 1 : 0));
    this.chats = found.length;
  }

  /** The value it had in enough chats, and in nearly all of them: a tenth can be readings that went wrong. */
  get steady(): string | null {
    const first = this.values[0];
    return first && first.chats >= ENOUGH && (this.chats - first.chats) * 10 <= this.chats ? first.text : null;
  }
  get varies(): boolean { return this.values.length > 1 && this.steady === null; }
  /** What to hold against the brief. A single wrong reading says nothing against it. */
  get believed(): string[] { const steady = this.steady; return steady === null ? this.values.map(value => value.text) : [steady]; }
}

interface Told { mark: Marker; text: string; }

/**
 * One for each marker, in the same order. `board` is made from the same markers and the brief. `identities` are those the Arena
 * lets you set, or null when that is not known. `seen` is what was found in attempts at the same scenario or world.
 *
 * All forms of a person or thing are judged together, because they are one name: when the first name was read as another than the
 * brief's, its last name is no longer right either, though nobody has seen that one.
 */
export function allFacts(marks: readonly Marker[], board: Pick<MarkerBoard, 'groups' | 'stated'>, identities: readonly Identity[] | null | undefined, seen: readonly SeenMarker[]): MarkerFact[] {
  // The count and the board know you by these names too, while the Arena's own word is missing.
  const chats = completed(seen, marks), own: ReadonlySet<string> = identities ? new Set(identities.map(one => one.variable)) : YOURS;
  const isDrawn = new Set(board.groups.flatMap(group => group.cards).filter(card => card.naming?.kind === 'changes').flatMap(card => card.forms.map(form => form.marker)));
  const stated = (mark: Marker): string | null => Object.hasOwn(board.stated, mark.marker) ? board.stated[mark.marker] : null;
  const facts = new Map<string, MarkerFact>();
  for (const { variable, marks: forms } of thingsOf(marks)) {
    const sights = new Map<string, Sight>();
    for (const mark of forms) if (!sights.has(mark.marker)) sights.set(mark.marker, new Sight(chats.flatMap(chat => chat.get(mark.marker) ?? [])));
    const names = namesAmong(forms), told = forms.flatMap((mark): Told[] => { const text = stated(mark); return text === null ? [] : [{ mark, text }]; });
    const varies = [...sights.values()].some(sight => sight.varies);
    const isSteady = forms.some(mark => names.has(mark.marker) && sights.get(mark.marker)?.steady != null);
    const isDisproved = forms.some(mark => sights.get(mark.marker)?.believed.some(value => contradicts(value, mark, told)) ?? false);
    for (const mark of forms) {
      const sight = sights.get(mark.marker) ?? new Sight([]), said = stated(mark);
      const [nature, source]: [Nature, FactSource] = own.has(variable) ? ['yours', 'seen']
        : sight.varies ? ['drawn', 'seen']
        : sight.steady !== null ? ['same', 'seen']
        : varies ? ['drawn', 'otherForm']
        : said !== null ? (isDisproved ? ['unknown', 'seen'] : ['same', 'brief'])
        // Five chats with one and the same name count more than a brief that says names are drawn.
        : isDrawn.has(mark.marker) && !isSteady ? ['drawn', 'brief']
        : ['unknown', 'seen'];
      facts.set(mark.marker, new MarkerFact(mark, nature, sight.values, sight.chats, said, source));
    }
  }
  return marks.flatMap(mark => facts.get(mark.marker) ?? []);
}

const WORDS = /[\p{L}\p{M}\p{N}]+/gu;

/** Whether this cannot be the one the brief names. An address or a username alone does not tell. */
function contradicts(value: string, mark: Marker, told: readonly Told[]): boolean {
  const said = told.find(one => one.mark.marker === mark.marker);
  if (said) return said.text !== value;
  const name = ['full', 'name', 'first'].map(form => told.find(one => fieldOf(one.mark) === form)?.text).find(text => text !== undefined);
  if (name === undefined) return false;
  const words = name.toLowerCase().match(WORDS) ?? [];
  switch (fieldOf(mark)) {
    case null: case 'first': case 'last': case 'full': case 'name': {
      const read = (value.toLowerCase().match(WORDS) ?? []).join('');
      return !words.some(word => read.includes(word));
    }
    case 'initials': return /\p{L}/u.exec(value.toLowerCase())?.[0] !== [...words[0] ?? ''][0];
    default: return false;
  }
}

/** The values of each chat by marker. A first and a last name make a full one, and a full name of two parts gives both, so a person
 *  counts as seen in every form of the name whichever one was used. */
function completed(seen: readonly SeenMarker[], marks: readonly Marker[]): Map<string, string>[] {
  const chats = new Map<string, Map<string, string>>();
  for (const one of seen) {
    const key = `${one.scenario.challenge}/${one.chat}`, chat = chats.get(key) ?? new Map<string, string>();
    chats.set(key, chat.set(one.marker, one.value));
  }
  const people = thingsOf(marks).map(thing => {
    const forms = new Map<string, string>();
    for (const mark of thing.marks) { const field = fieldOf(mark); if (field !== null && !forms.has(field)) forms.set(field, mark.marker); }
    return forms;
  }).filter(forms => forms.has('full'));
  for (const chat of chats.values()) {
    for (const forms of people) {
      const full = forms.get('full')!, whole = chat.get(full), first = forms.get('first'), last = forms.get('last');
      const parts = whole === undefined ? null : partsOfName(whole);
      if (parts) {
        if (first !== undefined && !chat.has(first)) chat.set(first, parts.first);
        if (last !== undefined && !chat.has(last)) chat.set(last, parts.last);
      } else if (whole === undefined) {
        const given = first === undefined ? undefined : chat.get(first), family = last === undefined ? undefined : chat.get(last);
        if (given !== undefined && family !== undefined) chat.set(full, `${given} ${family}`);
      }
    }
  }
  return [...chats.values()];
}
