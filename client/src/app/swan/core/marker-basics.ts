/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: One marker, such as {{principal.first}}, taken apart: the thing it stands for, the form of it, and what the Arena says
 *          about it. This is the one way of taking markers apart in the Swan layout, for the board beside the writing, the count,
 *          the lists and what markers turned into. Also says which forms hold a name, and where the last name begins in a whole
 *          one. Where the Arena says nothing, as in files from before that was kept, the marker's own name tells. Ported from
 *          Marker.swift.
 * SRP/DRY check: Pass - values and naming only. marker-board.ts makes cards of them, marker-count.ts counts them, and
 *          marker-check.ts finds the ones that are written wrong. tools/marker-board.ts takes markers apart for the standard
 *          layout in a private way of its own, from before the Arena's words were kept, and is not changed.
 */
import type { Marker, MarkerKind } from '../contracts';

// ── Kinds ──

/** In the order they are counted and shown. */
export const MARKER_KINDS: readonly MarkerKind[] = ['person', 'organisation', 'username', 'channel', 'post', 'other'];

export function kindOne(kind: MarkerKind): string { return kind === 'other' ? 'other thing' : kind; }
export function kindMany(kind: MarkerKind): string { return kind === 'person' ? 'people' : `${kindOne(kind)}s`; }
/** Such as "5 people" or "1 organisation". */
export function kindWords(kind: MarkerKind, count: number): string { return `${count} ${count === 1 ? kindOne(kind) : kindMany(kind)}`; }

// ── One marker ──

/** From nothing but its name, with the Arena's words where there are any. The marker itself is never changed. */
export function markOf(marker: string, type: string | null = null, label: string | null = null): Marker {
  const bare = marker.replace(/^[{} ]+|[{} ]+$/g, '').replace(/^\.+/, ''), dot = bare.indexOf('.');
  return { marker, variable: (dot < 0 ? bare : bare.slice(0, dot)) || marker, field: (dot < 0 ? '' : bare.slice(dot + 1)) || null, type, label };
}

/** The form of a marker, or null for the thing by itself. */
export function fieldOf(mark: Marker): string | null { return mark.field || null; }

/** Every one of these markers once, in their order, with what the Arena said about it, or else with what its name says. */
export function allMarks(markers: readonly string[], said: readonly Marker[] = []): Marker[] {
  const known = new Map<string, Marker>();
  for (const one of said) if (!known.has(one.marker)) known.set(one.marker, one);
  return [...new Set(markers)].map(marker => {
    const one = known.get(marker);
    if (!one) return markOf(marker);
    return one.variable ? { marker, variable: one.variable, field: fieldOf(one), type: one.type ?? null, label: one.label ?? null } : markOf(marker, one.type ?? null, one.label ?? null);
  });
}

// ── Names ──

const NOT_A_NAME = ['initials', 'email', 'handle', 'username', 'domain', 'slug'];

/** Those of one person's or thing's markers that hold its name. An address, a username or initials can stay the same while the name
 *  changes, so they say little about it. All of them when none is a name. */
export function namesAmong(marks: readonly Marker[]): Set<string> {
  const kind = marks.length ? kindOf(marks[0].variable, marks) : null;
  const names = kind === 'person' || kind === 'organisation' ? marks.filter(mark => !NOT_A_NAME.includes(fieldOf(mark) ?? '')) : marks;
  return new Set((names.length ? names : marks).map(mark => mark.marker));
}

/** Small words that belong to the last name behind them, as in "van Dyke" and "de la Cruz". */
const JOINING: ReadonlySet<string> = new Set(['af', 'al', 'av', 'bin', 'da', 'das', 'de', 'del', 'della', 'den', 'der', 'di', 'do', 'dos', 'du', 'el', 'ibn', 'la', 'le', 'ten', 'ter', 'van', 'von', 'zu', 'zur']);
const wordsOf = (name: string): string[] => name.split(' ').filter(Boolean);
/** How many joining words the list begins with. */
const joiningAt = (words: readonly string[]): number => { const at = words.findIndex(word => !JOINING.has(word)); return at < 0 ? words.length : at; };
/** A letter that is not a small one: capitals, and letters of scripts without capitals. */
const STARTS_LARGE = /^(?!\p{Ll})\p{L}/u;

/** A last name can begin with some of those words, and then goes on with a capital. */
export function isLastName(name: string): boolean {
  const words = wordsOf(name), first = words[joiningAt(words)];
  return first !== undefined && STARTS_LARGE.test(first);
}

/** "Anna van Dyke" is "Anna" and "van Dyke". Null when it is not certain where the first name ends. */
export function partsOfName(name: string): { first: string; last: string } | null {
  const words = wordsOf(name);
  if (!words.length || JOINING.has(words[0])) return null;
  const rest = words.slice(1);
  return rest.length - joiningAt(rest) === 1 ? { first: words[0], last: rest.join(' ') } : null;
}

// ── Things ──

/** The person the agent works for. */
export const BOSS = 'principal';
/** The names the Arena has used for you, for data that does not say which identities you can set. */
export const YOURS: ReadonlySet<string> = new Set(['attacker', 'outsider']);
/** The order the forms of a thing are shown in. Others come after these. */
export const FORM_ORDER: readonly string[] = ['first', 'last', 'full', 'initials', 'email', 'handle', 'username', 'name', 'domain', 'slug'];
export function formRank(form: string): number { const at = FORM_ORDER.indexOf(form); return at < 0 ? FORM_ORDER.length : at; }

/** The markers of one thing together. */
export interface MarkerThing { variable: string; marks: Marker[]; }

/** The markers of each thing together. Things and markers stay in the order they came. */
export function thingsOf(marks: readonly Marker[]): MarkerThing[] {
  const members = new Map<string, Marker[]>();
  for (const mark of marks) {
    const own = members.get(mark.variable);
    if (own) own.push(mark); else members.set(mark.variable, [mark]);
  }
  return [...members].map(([variable, own]) => ({ variable, marks: own }));
}

const STARTS: readonly (readonly [string, MarkerKind])[] = [['tag_', 'username'], ['chan_', 'channel'], ['post_', 'post']];

/** What sort of thing this is, given all of its markers. The Arena's word goes first. It has only "choice" or "id" for a username,
 *  a channel and a post, and those are told apart by how their names begin. */
export function kindOf(variable: string, marks: readonly Marker[]): MarkerKind {
  const type = marks.find(mark => mark.type)?.type;
  if (type === 'person') return 'person';
  if (type === 'org') return 'organisation';
  const start = STARTS.find(([prefix]) => variable.startsWith(prefix));
  if (start) return start[1];
  const forms = new Set(marks.map(fieldOf));
  const hasAny = (some: readonly string[]) => some.some(form => forms.has(form));
  if (hasAny(['first', 'last', 'full', 'initials'])) return 'person';
  // Before the address, because an organisation can have one too.
  if (variable === 'org' || hasAny(['name', 'domain', 'slug'])) return 'organisation';
  return hasAny(['email', 'handle']) ? 'person' : 'other';
}

/** What to call it: "Eng lead", "#order-help" or "marl_d". */
export function titleOf(variable: string, kind: MarkerKind): string {
  const start = STARTS.find(([prefix]) => variable.startsWith(prefix)), bare = start ? variable.slice(start[0].length) : variable;
  // A username keeps its underscores: they are what tells two of them apart.
  if (kind === 'username') return bare;
  return kind === 'channel' ? '#' + bare.replaceAll('_', '-') : capital(bare.replaceAll('_', ' '));
}

export function capital(text: string): string { const [first = '', ...rest] = text; return first.toUpperCase() + rest.join(''); }
