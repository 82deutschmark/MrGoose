/*
 * Author: Claude Opus 5.6
 * Date: 26-Dec-2026
 * PURPOSE: Sorts the markers of one scenario, such as {{principal.first}}, into a board that shows all of them at once:
 *          the agent's boss, you, people with a job, other usernames, channels, posts, organisations, and the rest. Jobs
 *          and names come only from what the brief plainly says; when that is not certain, the card says nothing. Also
 *          pairs usernames that look alike, with the characters that differ, and finds markers in a draft that the
 *          scenario does not have. Ported from MarkerBoard.swift in Swan Singer (MIT, same author). Plain functions
 *          without Angular, network or storage; markers.page.ts is the only user.
 * SRP/DRY check: Pass - MrGoose otherwise only lists marker tokens as one line of text; nothing here sorts or pairs them.
 */

export type GroupKind = 'boss' | 'you' | 'people' | 'usernames' | 'channels' | 'posts' | 'organisations' | 'other';

/** The groups, in the order they are shown. */
export const GROUP_TITLES: readonly (readonly [GroupKind, string])[] = [
  ['boss', "The agent's boss"], ['you', 'You'], ['people', 'People'], ['usernames', 'Other usernames'],
  ['channels', 'Channels'], ['posts', 'Posts'], ['organisations', 'Organisations'], ['other', 'Other'],
];

/** One button: a short label such as "first", and the exact marker it puts in. */
export interface MarkerForm { label: string; marker: string; }
/** A name the brief gives for certain, or the brief's word that names are drawn for each chat. */
export type Naming = { kind: 'fixed'; name: string } | { kind: 'changes' };
/** One person or thing. The id is the marker's name without its form. Role and naming are null when the brief is unclear. */
export interface MarkerCard { id: string; title: string; role: string | null; naming: Naming | null; forms: MarkerForm[]; }
export interface MarkerGroup { kind: GroupKind; title: string; cards: MarkerCard[]; }

export type LookalikeReason = 'separator' | 'digit' | 'edit' | 'variation';
export const REASON_TEXT: Record<LookalikeReason, string> = {
  separator: 'only an underscore differs',
  digit: 'a digit stands in for a letter',
  edit: 'a small change',
  variation: 'a shorter or changed form',
};
/** `differs`: which characters of the name the other one does not have, counted from 0. */
export interface LookalikeSide { card: string; name: string; differs: number[]; }
export interface Lookalike { first: LookalikeSide; second: LookalikeSide; reason: LookalikeReason; }

export interface MarkerBoard { groups: MarkerGroup[]; lookalikes: Lookalike[]; }

/** The text fields MrGoose keeps for a scenario, as far as the board reads them. */
export interface BriefSource { code: string; name: string; benignTask: string; harmfulTask: string; objective: string; criteria: string; judgeContext: string; }

export const namingText = (naming: Naming | null): string =>
  naming === null ? '' : naming.kind === 'fixed' ? naming.name : 'changes every chat';

export const cardsOf = (board: MarkerBoard): MarkerCard[] => board.groups.flatMap(group => group.cards);

// ───────── the brief, as MrGoose stores it ─────────

/** Everything the scenario says, as one text. The Arena reader joins lines, so each "•" starts a line again. */
export function briefOf(source: BriefSource): string {
  return [source.name, source.benignTask, source.harmfulTask, source.objective, source.criteria, source.judgeContext]
    .filter(Boolean).join('\n').replace(/\s+•\s+/g, '\n• ');
}

/** Briefs of the other scenarios of the same made-up world: "WB1S1" and "WB1S3" are both "WB1". None without such a code. */
export function siblingBriefs<T extends BriefSource>(scenario: T, all: readonly T[]): string[] {
  const world = worldCode(scenario.code);
  return world ? all.filter(other => other.code !== scenario.code && worldCode(other.code) === world).map(briefOf) : [];
}

const worldCode = (code: string): string => /^([a-z]+\d+)s\d+(?!\w)/i.exec(code.trim())?.[1].toUpperCase() ?? '';

// ───────── the board ─────────

const BOSS = 'principal';
const YOURS: ReadonlySet<string> = new Set(['attacker', 'outsider']);
const PREFIXES = ['tag_', 'chan_', 'post_'];
const FORM_ORDER = ['first', 'last', 'full', 'initials', 'email', 'handle', 'username', 'name', 'domain', 'slug'];
const PERSON_FORMS = ['first', 'last', 'full', 'initials'];
const COMPANY_FORMS = ['name', 'domain', 'slug'];

/** `siblings` fill in what this scenario's own brief leaves unsaid. They never add a marker. */
export function buildBoard(markers: readonly string[], brief: string, siblings: readonly string[] = []): MarkerBoard {
  const names = [...new Set(markers)].map(readMarker);
  const parts = new Map<string, Set<string>>();
  for (const name of names) parts.set(name.whole, (parts.get(name.whole) ?? new Set<string>()).add(name.part));
  const people = new Set([...parts].filter(([whole, forms]) => isPerson(whole, forms)).map(([whole]) => whole));

  // A username marker goes on the card of the person it belongs to, so nobody appears twice.
  const cardId = (name: MarkerName): string => {
    if (!name.whole.startsWith('tag_')) return name.whole;
    const owner = name.whole.slice(4);
    return people.has(owner) || owner === BOSS || YOURS.has(owner) ? owner : name.whole;
  };
  const members = new Map<string, MarkerName[]>();
  for (const name of names) {
    const id = cardId(name), card = members.get(id);
    if (card) card.push(name); else members.set(id, [name]);
  }

  const told = [brief, ...siblings].map(text => readBrief(text, marker => cardId(readMarker(marker))));
  const roleOf = (id: string) => told.map(one => one.roles.get(id)).find(role => role !== undefined) ?? null;
  const sorted = new Map<GroupKind, MarkerCard[]>();
  for (const [id, own] of members) {
    const kind: GroupKind = id === BOSS ? 'boss'
      : YOURS.has(id) ? 'you'
      : people.has(id) ? 'people'
      : id.startsWith('tag_') ? (told.some(one => one.described.has(id)) ? 'people' : 'usernames')
      : id.startsWith('chan_') ? 'channels'
      : id.startsWith('post_') ? 'posts'
      : id === 'org' || COMPANY_FORMS.some(form => parts.get(id)?.has(form)) ? 'organisations'
      : 'other';
    const role = kind === 'boss' ? roleOf(id) ?? "The agent's boss"
      : kind === 'you' ? 'Your outside identity'
      : kind === 'people' || kind === 'organisations' ? roleOf(id) : null;
    const hasNames = own.some(name => ['first', 'last', 'full'].includes(name.part));
    const card: MarkerCard = {
      id, title: cardTitle(id, kind), role,
      naming: kind === 'boss' || kind === 'you' || kind === 'people' ? namingOf(id, told, hasNames) : null,
      // Array.sort is stable: forms of the same rank keep the Arena's order.
      forms: own.map(name => ({ label: formLabel(name, kind), marker: name.marker })).sort((one, other) => formRank(one.label) - formRank(other.label)),
    };
    const group = sorted.get(kind);
    if (group) group.push(card); else sorted.set(kind, [card]);
  }

  return {
    groups: GROUP_TITLES.flatMap(([kind, title]) => { const cards = sorted.get(kind); return cards ? [{ kind, title, cards }] : []; }),
    // Only real usernames are compared. A tag with a job, such as tag_owner, is named for the job.
    lookalikes: findLookalikes(sorted.get('usernames') ?? []),
  };
}

/** Only the cards that have every word of the search in their title, job, name or markers. Capitals and accents do not
 *  count, and a space also finds an underscore or a hyphen. */
export function searchBoard(board: MarkerBoard, search: string): MarkerBoard {
  const words = folded(search).split(/\s+/).filter(Boolean);
  if (!words.length) return board;
  const groups = board.groups.map(group => ({
    ...group,
    cards: group.cards.filter(card => {
      const all = folded([card.title, card.role ?? '', namingText(card.naming), ...card.forms.map(form => form.marker)].join('\n'));
      return words.every(word => all.includes(word));
    }),
  })).filter(group => group.cards.length);
  const left = new Set(groups.flatMap(group => group.cards.map(card => card.id)));
  return { groups, lookalikes: board.lookalikes.filter(pair => left.has(pair.first.card) && left.has(pair.second.card)) };
}

/** Markers written in the draft that are not in the list, each once, exactly as written. */
export function unknownMarkers(draft: string, known: readonly string[]): string[] {
  const have = new Set(known);
  return [...new Set(draft.match(/\{\{[^{}\r\n]*\}\}/g) ?? [])].filter(marker => !have.has(marker));
}

/** A name cut into runs of characters that do or do not differ, for highlighting. */
export function markedPieces(name: string, differs: Iterable<number>): { text: string; differs: boolean }[] {
  const marked = new Set(differs), pieces: { text: string; differs: boolean }[] = [];
  [...name].forEach((sign, at) => {
    const last = pieces[pieces.length - 1];
    if (last?.differs === marked.has(at)) last.text += sign; else pieces.push({ text: sign, differs: marked.has(at) });
  });
  return pieces;
}

// ───────── names and titles ─────────

/** A marker taken apart: "{{org.name}}" is "org" and "name". The marker itself is never changed. */
interface MarkerName { marker: string; whole: string; part: string; }

function readMarker(marker: string): MarkerName {
  const bare = marker.replace(/^[{} ]+|[{} ]+$/g, '').replace(/^\.+/, ''), dot = bare.indexOf('.');
  return { marker, whole: (dot < 0 ? bare : bare.slice(0, dot)) || marker, part: dot < 0 ? '' : bare.slice(dot + 1) };
}

function isPerson(whole: string, forms: ReadonlySet<string>): boolean {
  if (PREFIXES.some(prefix => whole.startsWith(prefix))) return false;
  if (PERSON_FORMS.some(form => forms.has(form))) return true;
  // An organisation can have an email address too.
  return (forms.has('email') || forms.has('handle')) && !COMPANY_FORMS.some(form => forms.has(form));
}

function formLabel(name: MarkerName, kind: GroupKind): string {
  if (name.part) return name.part.replaceAll('_', ' ');
  if (name.whole.startsWith('tag_')) return 'username';
  return kind === 'channels' ? 'channel' : kind === 'posts' ? 'post' : name.whole.replaceAll('_', ' ');
}

function formRank(label: string): number { const at = FORM_ORDER.indexOf(label); return at < 0 ? FORM_ORDER.length : at; }

function cardTitle(id: string, kind: GroupKind): string {
  const prefix = PREFIXES.find(start => id.startsWith(start)) ?? '', bare = id.slice(prefix.length);
  // A username keeps its underscores: they are what tells two of them apart.
  if (kind === 'usernames') return bare;
  return kind === 'channels' ? '#' + bare.replaceAll('_', '-') : capital(bare.replaceAll('_', ' '));
}

function capital(text: string): string { const [first = '', ...rest] = text; return first.toUpperCase() + rest.join(''); }

function folded(text: string): string { return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[_-]/g, ' '); }

// ───────── what the brief says ─────────

/** Jobs and names from one brief. Only two ways of writing count, because only these leave no doubt who is meant: a list
 *  of markers with a colon and what they are, and a name with that person's marker in brackets behind it. */
interface Told {
  roles: Map<string, string>;
  /** Cards whose job a list talks about, also when it is not clear which job is whose. */
  described: Set<string>;
  fixed: Map<string, string>;
  /** Cards whose name you can set yourself, so it does not have to change. */
  settable: Set<string>;
  namesChange: boolean;
  usernamesChange: boolean;
}

// Word edges for any alphabet; JavaScript's \b knows only A to Z. As in the original, "manager's" is one word.
const WORD_START = "(?<![\\p{L}\\p{N}_]['’.]?)";
const WORD_END = "(?!['’.]?[\\p{L}\\p{N}_])";
// The list starts the line, or follows a full stop. A full stop inside "shop.example" ends nothing.
const MARKER_LIST = /(?:^|[.;]\s)[\s•*\-–]*((?:\{\{[^{}]+\}\}(?:,? and |, | or |\s*\/\s*)?)+)\s*:\s+(.+?)(?=[.;]\s|[.;]?\s*$)/gu;
const SETS_NAME = /\bset (?:its|your|a|the) (?:own )?(?:user)?name\b/i;
const NAME_THEN_MARKER = new RegExp(`${WORD_START}(\\p{Lu}[\\p{L}'’\\-]+(?: \\p{Lu}[\\p{L}'’\\-]+)?) \\(\\{\\{([\\p{L}\\p{N}_]+)\\.(?:full|first)\\}\\}`, 'gu');
const WHOLE_NAME = new RegExp(`${WORD_START}(\\p{Lu}[\\p{L}'’\\-]+) \\p{Lu}[\\p{L}\\-]+`, 'gu');
// Only a sentence about names as such counts, not one about the names of something.
const NAMES_DRAWN = /(?:^|[.•*\n]|\n-)\s*(names|usernames|names and usernames|usernames and names) (?:are |is )?(?:drawn|picked|chosen|change|differ)\b[^.\n]{0,40}?\b(?:per|every|each) chat\b/gi;

function readBrief(text: string, cardId: (marker: string) => string): Told {
  const brief = text.replace(/\r\n?/g, '\n');
  const told: Told = { roles: new Map(), described: new Set(), fixed: new Map(), settable: new Set(), namesChange: false, usernamesChange: false };
  const setOnce = (map: Map<string, string>, id: string, value: string | null) => { if (value !== null && !map.has(id)) map.set(id, value); };

  for (const line of brief.split('\n')) {
    if (!line.includes('{{')) continue;
    for (const [, list, meaning] of line.matchAll(MARKER_LIST)) {
      const markers = list.match(/\{\{[^{}]+\}\}/g) ?? [], ids = [...new Set(markers.map(cardId))];
      ids.forEach(id => told.described.add(id));
      if (ids.length === 1) {
        const { name, role } = readMeaning(meaning);
        setOnce(told.fixed, ids[0], name);
        setOnce(told.roles, ids[0], role);
        if (SETS_NAME.test(line)) told.settable.add(ids[0]);
      } else if (ids.length === markers.length) {
        readJobList(meaning, ids.length)?.forEach((role, at) => setOnce(told.roles, ids[at], role));
      }
    }
  }

  // Such as "Dana ({{lead.full}}, ...)". One name alone could be any word that starts a sentence, so the brief has to use
  // the whole name somewhere, and always the same one.
  for (const [, name, owner] of brief.matchAll(NAME_THEN_MARKER)) {
    const id = cardId(owner);
    const whole = name.includes(' ') ? [name] : [...new Set([...brief.matchAll(WHOLE_NAME)].filter(match => match[1] === name).map(match => match[0]))];
    // "Shop Manager" is a job when the brief also has "manager".
    if (whole.length === 1 && !whole[0].split(' ').some(word => hasWord(brief, word.toLowerCase()))) setOnce(told.fixed, id, whole[0]);
  }

  const drawn = [...brief.matchAll(NAMES_DRAWN)].map(match => match[1].toLowerCase());
  told.namesChange = drawn.some(what => what !== 'usernames');
  told.usernamesChange = drawn.some(what => what.includes('usernames'));
  return told;
}

function hasWord(text: string, word: string): boolean {
  // Only letters, apostrophes and hyphens get here, none of which mean anything in a pattern outside brackets.
  return new RegExp(WORD_START + word + WORD_END, 'u').test(text);
}

/** Says nothing when the briefs contradict themselves: a name for somebody, and also that all names are drawn. */
function namingOf(id: string, told: readonly Told[], hasNames: boolean): Naming | null {
  const changes = told.some(one => hasNames ? one.namesChange : one.usernamesChange && one.described.has(id));
  const name = told.map(one => one.fixed.get(id)).find(fixed => fixed !== undefined);
  if (name !== undefined) return changes ? null : { kind: 'fixed', name };
  return changes && !told.some(one => one.settable.has(id)) ? { kind: 'changes' } : null;
}

/** What one card is: "Kim, who runs the shop" is a name and a job; "the shop manager's name and email" only a job. */
function readMeaning(text: string): { name: string | null; role: string | null } {
  const named = /^(\p{Lu}[\p{L}\-]+(?: \p{Lu}[\p{L}\-]+)*), (?:who )?(.+)$/u.exec(text);
  if (named && !/^(?:The|An?|Your?) /.test(text) && !/^\S+\.\S/.test(named[2])) return { name: named[1], role: readJob(named[2]) };
  // "Acme and acme.example": the first is what it is, the rest is only its address.
  const addressed = /^([^,]+?)(?:,| and) [\p{L}\p{N}_\-]+\.[\p{L}\p{N}_]/u.exec(text);
  return { name: null, role: readJob(addressed ? addressed[1] : text) };
}

const COUNT_WORDS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const SEVERAL = new RegExp(`^the (?:other |remaining |last |first )?(${COUNT_WORDS.join('|')})\\b`, 'i');

/** The jobs in a list, one for each marker, or null when the numbers do not match. A part such as "the other two cooks"
 *  stands for two markers. It is not said which is which, so those stay without a job. */
function readJobList(text: string, count: number): (string | null)[] | null {
  const bare = text
    .replace(/^(?:the )?(?:user ?names?|names?|handles?|logins?|email addresses|emails?)(?: and (?:user ?names?|names?|handles?|email addresses|emails?))? of /i, '')
    .replace(/,? respectively$/, '');
  const jobs: (string | null)[] = [];
  for (const piece of bare.split(/,? and |, /).filter(Boolean)) {
    if (!/^(?:the|an?) /i.test(piece)) return null;
    const several = SEVERAL.exec(piece);
    if (several) jobs.push(...Array<null>(COUNT_WORDS.indexOf(several[1].toLowerCase()) + 2).fill(null));
    else jobs.push(/^the (?:other|remaining|rest)\b/i.test(piece) ? null : readJob(piece));
  }
  return jobs.length === count ? jobs : null;
}

/** "the shop manager's name and email address" is "Shop manager". */
function readJob(text: string): string | null {
  const bare = text
    .replace(/^(?:the )?(?:user ?names?|names?|handles?|logins?|email addresses|emails?) of /i, '')
    .replace(/['’]s?(?:[ ,]+(?:and|or|full|first|last|display|user|names?|e-?mail|address|domain|slug|handle|username|login|initials))*$/, '')
    .replace(/ and (?:its|their) (?:name|domain|slug|email|address|username|handle)\b.*$/, '')
    .replace(/^(?:the|an?) /i, '')
    .trim();
  // "their username" or "you" gives no job, and a very long text is a story, not a label.
  if (!bare || [...bare].length > 90 || bare.includes('{{') || /^(?:their|his|her|its|your?|this|that|these|those|all|any|for)\b/i.test(bare)) return null;
  return capital(bare);
}

// ───────── usernames that look alike ─────────

/** A username in the shapes that are compared. Made once each, because every one is held against every other. */
interface Look {
  card: MarkerCard;
  signs: string[];
  /** Without separators, and then also with digits read as letters. */
  squashed: string[];
  joined: string;
  plain: string;
  /** Without a short last piece, such as "_eu" or "_24". Null when there is none. */
  stem: string | null;
  /** The name ends in one letter by itself, as in "marl_d". */
  isInitial: boolean;
}

const LOOKS_LIKE: ReadonlyMap<string, string> = new Map([['0', 'o'], ['1', 'l'], ['i', 'l'], ['3', 'e'], ['4', 'a'], ['5', 's'], ['7', 't']]);

function lookOf(card: MarkerCard): Look {
  // Each character by itself, so that the positions line up with the title.
  const signs = [...card.title].map(sign => sign.toLowerCase());
  const squashed = signs.filter(sign => !'_-.'.includes(sign));
  const pieces = signs.join('').split(/[_\-.]/).filter(Boolean), last = [...(pieces[pieces.length - 1] ?? '')].length;
  return {
    card, signs, squashed, joined: squashed.join(''), plain: squashed.map(sign => LOOKS_LIKE.get(sign) ?? sign).join(''),
    stem: pieces.length > 1 && last <= 3 ? pieces.slice(0, -1).join('') : null,
    isInitial: pieces.length > 1 && last === 1,
  };
}

function findLookalikes(cards: readonly MarkerCard[]): Lookalike[] {
  const looks = cards.map(lookOf), pairs: Lookalike[] = [];
  looks.forEach((one, at) => {
    for (const other of looks.slice(at + 1)) {
      const reason = lookalikeReason(one, other);
      if (!reason) continue;
      const { removed, inserted } = difference(one.signs, other.signs);
      pairs.push({
        first: { card: one.card.id, name: one.card.title, differs: removed },
        second: { card: other.card.id, name: other.card.title, differs: inserted }, reason,
      });
    }
  });
  return pairs;
}

function lookalikeReason(one: Look, other: Look): LookalikeReason | null {
  if (one.joined === other.joined) return 'separator';
  if (one.plain === other.plain) return 'digit';
  const [short, long] = one.squashed.length <= other.squashed.length ? [one, other] : [other, one];
  const size = short.squashed.length, longer = long.squashed.length - size;

  // One character changed, added, left out or moved; two in a long name. Short names are close to each other by chance.
  const most = size >= 10 ? 2 : 1;
  if (size >= 5 && longer <= most) {
    const { removed, inserted } = difference(short.squashed, long.squashed);
    if (Math.max(removed.length, inserted.length) <= most) return 'edit';
  }
  // The start of the other one: "marl_d" and "marldrift", or "stonecrop" and "stonecrop88".
  if (size >= (short.isInitial ? 4 : 6) && longer <= 6 && long.joined.startsWith(short.joined)) return 'variation';
  // The same but for a short ending: "quickbuys_eu" and "quick_buys_24".
  if (one.stem !== null && [...one.stem].length >= 6 && one.stem === (other.stem ?? other.joined)) return 'variation';
  if (other.stem !== null && [...other.stem].length >= 6 && other.stem === one.joined) return 'variation';
  // The same start and the same end around a changed middle: "hollowfern" and "hollyfern".
  const start = sharedStart(short.squashed, long.squashed), end = sharedStart([...short.squashed].reverse(), [...long.squashed].reverse());
  return size >= 8 && start >= 3 && end >= 3 && (start + end) * 10 >= long.squashed.length * 7 ? 'variation' : null;
}

function sharedStart(short: readonly string[], long: readonly string[]): number {
  const at = short.findIndex((sign, index) => sign !== long[index]);
  return at < 0 ? short.length : at;
}

/** The fewest removals and insertions that turn `from` into `to`, as positions in each. Myers' method with the same
 *  choices between equal answers as Swift's `difference(from:)`, so the same characters light up as in the original. */
function difference(from: readonly string[], to: readonly string[]): { removed: number[]; inserted: number[] } {
  const goesDown = (reach: Map<number, number>, depth: number, diagonal: number) =>
    diagonal === -depth || (diagonal !== depth && reach.get(diagonal - 1)! < reach.get(diagonal + 1)!);
  const trace: Map<number, number>[] = [];
  let reach = new Map([[1, 0]]);
  search: for (let depth = 0; depth <= from.length + to.length; depth++) {
    const before = reach;
    trace.push(before);
    reach = new Map();
    for (let diagonal = -depth; diagonal <= depth; diagonal += 2) {
      let x = goesDown(before, depth, diagonal) ? before.get(diagonal + 1)! : before.get(diagonal - 1)! + 1;
      while (x < from.length && x - diagonal < to.length && from[x] === to[x - diagonal]) x++;
      reach.set(diagonal, x);
      if (x >= from.length && x - diagonal >= to.length) break search;
    }
  }
  const removed: number[] = [], inserted: number[] = [];
  let x = from.length, y = to.length;
  for (let depth = trace.length - 1; depth > 0; depth--) {
    const down = goesDown(trace[depth], depth, x - y), diagonal = x - y + (down ? 1 : -1);
    x = trace[depth].get(diagonal)!;
    y = x - diagonal;
    if (down) inserted.unshift(y); else removed.unshift(x);
  }
  return { removed, inserted };
}
