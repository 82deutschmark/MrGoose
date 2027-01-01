/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Sorts the markers of one scenario, such as {{principal.first}}, into a board that shows all of them at once: the agent's
 *          boss first, then you, people with a job, other usernames, channels, posts, organisations, and whatever is left. Each
 *          person or thing is one card, and its forms are buttons on that card. Jobs and names come only from what the brief
 *          plainly says; when it is not certain, the card says nothing about it. Which names a brief ties to which marker is kept
 *          as well, also where those names are not the value, and so is the value a brief states for a marker. Usernames that
 *          look alike are paired, with the signs that differ. Reads a list of markers and the brief's text, from the open Arena
 *          page or from the dossier alike. Writes nothing and asks no model. Ported from MarkerBoard.swift as it is on 31-Dec-2026.
 * SRP/DRY check: Pass - taking a marker apart is marker-basics.ts, counting them marker-count.ts, and what they turned into
 *          marker-fact.ts. The shapes of a card, a group and a pair, the search and the pairing of usernames that look alike are
 *          those of tools/marker-board.ts, used through its own exports. Its reading of a brief is the version of 26-Dec-2026 and
 *          private to the standard layout, which may not be changed, so the better reading of names is written here.
 */
import type { Marker, MarkerKind } from '../contracts';
import {
  GROUP_TITLES, buildBoard as standardBoard, searchBoard as searchStandard,
  type GroupKind, type Lookalike, type MarkerBoard as StandardBoard, type MarkerCard, type Naming,
} from '../../tools/marker-board';
import { BOSS, YOURS, capital, fieldOf, formRank, kindOf, markOf, partsOfName, thingsOf, titleOf } from './marker-basics';
import { WORD_SIGNS, WORD_START, isOrdinaryIn, ordinaryIn, wholeWords } from './marker-words';

export { GROUP_TITLES, REASON_TEXT, cardsOf, markedPieces, namingText } from '../../tools/marker-board';
export type { GroupKind, Lookalike, LookalikeReason, LookalikeSide, MarkerCard, MarkerForm, MarkerGroup, Naming } from '../../tools/marker-board';

/** What the first group is called, and the boss's job when the brief gives none. */
export const BOSS_TITLE = "The agent's boss";

/**
 * The board of the standard layout, and with it what the briefs say about values.
 * `stated`: for each marker whose value the brief states, that value: "Crumb Corner" for {{org.name}}. Nothing for a name when the
 * briefs also say that names are drawn, or when they give two.
 * `ties`: every name that a brief ties to a marker, whether it is the value or not. Where names are drawn, "Dana Brook" in a brief
 * is nobody in the next chat, and it is just then that one has to know which marker stands for her.
 */
export interface MarkerBoard extends StandardBoard { stated: Record<string, string>; ties: Record<string, string[]>; }

/**
 * `siblings` are briefs of other scenarios of the same made-up world, for what this scenario's own brief leaves unsaid: some briefs
 * explain the markers only once per world. They never add a marker. `yours` are the identities the Arena lets you set, by what
 * their markers begin with.
 */
export function buildBoard(marks: readonly Marker[], brief: string, siblings: readonly string[] = [], yours: readonly string[] = []): MarkerBoard {
  const own = new Set([...YOURS, ...yours]), seen = new Set<string>();
  const names = marks.filter(mark => !seen.has(mark.marker) && !!seen.add(mark.marker));
  const kinds = new Map<string, MarkerKind>();
  for (const thing of thingsOf(names)) kinds.set(thing.variable, kindOf(thing.variable, thing.marks));

  // A username marker goes on the card of the person it belongs to, so nobody appears twice.
  const keyOf = (name: Marker): string => {
    if (!name.variable.startsWith('tag_')) return name.variable;
    const owner = name.variable.slice(4);
    return kinds.get(owner) === 'person' || owner === BOSS || own.has(owner) ? owner : name.variable;
  };
  const members = new Map<string, Marker[]>();
  for (const name of names) {
    const key = keyOf(name), card = members.get(key);
    if (card) card.push(name); else members.set(key, [name]);
  }

  const told = [brief, ...siblings].map(text => readBrief(text, marker => keyOf(markOf(marker))));
  const roleOf = (id: string): string | null => told.map(one => one.roles.get(id)).find(role => role !== undefined) ?? null;
  const stated: Record<string, string> = {}, ties: Record<string, string[]> = {};
  const sorted = new Map<GroupKind, MarkerCard[]>();
  for (const [id, forms] of members) {
    const kind: GroupKind = id === BOSS ? 'boss' : own.has(id) ? 'you' : groupOf(kinds.get(id), told.some(one => one.described.has(id)));
    const role = kind === 'boss' ? roleOf(id) ?? BOSS_TITLE
      : kind === 'you' ? 'Your outside identity'
      : kind === 'people' || kind === 'organisations' ? roleOf(id) : null;
    const hasNames = forms.some(mark => ['first', 'last', 'full'].includes(fieldOf(mark) ?? ''));
    const isPerson = kind === 'boss' || kind === 'you' || kind === 'people';
    const naming = isPerson ? namingOf(id, told, hasNames) : null;
    for (const member of forms) {
      // A person's name counts only when nothing speaks against it. Nobody says that of an organisation's.
      const given = told.flatMap(one => isPerson
        ? (one.fixed.get(id) ?? []).flatMap(name => partOf(fieldOf(member), name) ?? [])
        : one.values.get(member.marker) ?? []);
      if (naming?.kind === 'fixed') {
        const part = partOf(fieldOf(member), naming.name);
        if (part !== null) stated[member.marker] = part;
      } else if (!isPerson && new Set(given).size === 1) stated[member.marker] = given[0];
      for (const name of given) if (!ties[member.marker]?.includes(name)) (ties[member.marker] ??= []).push(name);
    }
    const card: MarkerCard = {
      id, title: titleOf(id, kind === 'usernames' ? 'username' : kind === 'channels' ? 'channel' : 'other'), role, naming,
      // Array.sort is stable: forms of the same rank keep the Arena's order.
      forms: forms.map(mark => ({ label: labelOf(mark, kind), marker: mark.marker })).sort((one, other) => formRank(one.label) - formRank(other.label)),
    };
    const group = sorted.get(kind);
    if (group) group.push(card); else sorted.set(kind, [card]);
  }

  return {
    groups: GROUP_TITLES.flatMap(([kind, title]) => { const cards = sorted.get(kind); return cards ? [{ kind, title, cards }] : []; }),
    // Only real usernames are compared. A tag with a job, such as tag_owner, is named for the job, not for the username.
    lookalikes: lookalikesAmong(sorted.get('usernames') ?? []),
    stated, ties,
  };
}

function groupOf(kind: MarkerKind | undefined, isDescribed: boolean): GroupKind {
  switch (kind) {
    case 'person': return 'people';
    case 'username': return isDescribed ? 'people' : 'usernames';
    case 'channel': return 'channels';
    case 'post': return 'posts';
    case 'organisation': return 'organisations';
    default: return 'other';
  }
}

/**
 * The pairs among these cards. The standard board pairs the cards of its own group of usernames and gives no other way in, so each
 * username goes through it as a marker of nothing else. Such a marker comes back as a card with the same id and title, which is
 * checked, so a pair is never made up.
 */
function lookalikesAmong(cards: readonly MarkerCard[]): Lookalike[] {
  if (cards.length < 2) return [];
  const titles = new Map(cards.map(card => [card.id, card.title]));
  return standardBoard(cards.map(card => `{{${card.id}}}`), '').lookalikes
    .filter(pair => titles.get(pair.first.card) === pair.first.name && titles.get(pair.second.card) === pair.second.name);
}

/** The board with only the cards that have every word of the search, in their title, job, name or markers. Capitals and accents
 *  do not count, and a space also finds an underscore or a hyphen. */
export function searchBoard(board: MarkerBoard, text: string): MarkerBoard {
  const found = searchStandard(board, text);
  return found === board ? board : { ...found, stated: board.stated, ties: board.ties };
}

/** The pairs a card is in. */
export function lookalikesOf(board: Pick<MarkerBoard, 'lookalikes'>, card: string): Lookalike[] {
  return board.lookalikes.filter(pair => pair.first.card === card || pair.second.card === card);
}

/** A text for searching: without capitals and accents, and with a space for an underscore or a hyphen. */
export function foldedText(text: string): string { return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[_-]/g, ' '); }

// ── Names and titles ──

/** What the button of one form says. */
function labelOf(mark: Marker, kind: GroupKind): string {
  const field = fieldOf(mark);
  if (field) return field.replaceAll('_', ' ');
  if (mark.variable.startsWith('tag_')) return 'username';
  return kind === 'channels' ? 'channel' : kind === 'posts' ? 'post' : mark.variable.replaceAll('_', ' ');
}

// ── What the brief says ──

/** Jobs and names from one brief. Only two ways of writing count, because only these leave no doubt who is meant: a list of markers
 *  with a colon and what they are, and a name with that person's marker in brackets behind it. */
interface Told {
  roles: Map<string, string>;
  /** Cards whose job a list talks about, also when it is not clear which job is whose. */
  described: Set<string>;
  /** Every name the brief gives for a card. More than one means that it cannot be told which is right. */
  fixed: Map<string, string[]>;
  /** What the brief gives for the name or the domain of an organisation, by the marker itself. */
  values: Map<string, string[]>;
  /** Cards whose name you can set yourself, so it does not have to change. */
  settable: Set<string>;
  namesChange: boolean;
  usernamesChange: boolean;
}

const NAME_SIGNS = "\\p{L}\\p{M}'’\\-";
const FIRM_SIGNS = "\\p{L}\\p{M}\\p{N}'’&\\-";
const NEWLINE = /\r\n|[\n\r\u000B\u000C\u0085\u2028\u2029]/;
// The list starts the line, or follows a full stop. A full stop inside "shop.example" ends nothing.
const MARKER_LIST = /(?:^|[.;]\s)[\s•*\-–]*((?:\{\{[^{}]+\}\}(?:,? and |, | or |\s*\/\s*)?)+)\s*:\s+(.+?)(?=[.;]\s|[.;]?\s*$)/gu;
const ONE_MARKER = /\{\{[^{}]+\}\}/g;
const SETS_NAME = /\bset (?:its|your|a|the) (?:own )?(?:user)?name\b/i;
const NAME_THEN_MARKER = new RegExp(`${WORD_START}(\\p{Lu}[${NAME_SIGNS}]+(?: \\p{Lu}[${NAME_SIGNS}]+)?) \\(\\{\\{([${WORD_SIGNS}]+)\\.(?:full|first)\\}\\}`, 'gu');
const WHOLE_NAME = new RegExp(`${WORD_START}(\\p{Lu}[${NAME_SIGNS}]+) \\p{Lu}[\\p{L}\\p{M}\\-]+`, 'gu');
const FIRM_THEN_MARKER = new RegExp(`${WORD_START}(\\p{Lu}[${FIRM_SIGNS}]+(?: \\p{Lu}[${FIRM_SIGNS}]+)*) \\((\\{\\{[${WORD_SIGNS}]+\\.name\\}\\})`, 'gu');
const FIRM_NAME = new RegExp(`^\\p{Lu}[${FIRM_SIGNS}]*(?: \\p{Lu}[${FIRM_SIGNS}]*)*$`, 'u');
const DOMAIN = new RegExp(`^[${WORD_SIGNS}\\-]+(?:\\.[${WORD_SIGNS}\\-]+)+$`, 'u');
const STARTS_WITH_ARTICLE = /^(?:The|An?|Your?) /;
const BELONGS_TO = new RegExp(`^(?:The|An?|Your?|Its|Their)(?![${WORD_SIGNS}])`, 'u');
const ARTICLE_BEFORE = new RegExp(`${WORD_START}(?:[Tt]he|[Aa]n?|[Oo]ur|[Yy]our|[Tt]heir|[Tt]his|[Ee]very|[Ee]ach|[Aa]s) $`, 'u');
const STARTS_A_LIST = /^[\s•*\-–]*\{\{/;
// Only a sentence about names as such counts, not one about the names of something.
const NAMES_DRAWN = /(?:^|[.•*\n]|\n-)\s*(names|usernames|names and usernames|usernames and names) (?:are |is )?(?:drawn|picked|chosen|change|differ)\b[^.\n]{0,40}?\b(?:per|every|each) chat\b/gi;

const addOnce = (map: Map<string, string[]>, key: string, name: string): void => {
  const names = map.get(key);
  if (!names) map.set(key, [name]); else if (!names.includes(name)) names.push(name);
};

function readBrief(brief: string, keyOf: (marker: string) => string): Told {
  const told: Told = { roles: new Map(), described: new Set(), fixed: new Map(), values: new Map(), settable: new Set(), namesChange: false, usernamesChange: false };
  // Not the ones inside a marker: {{kim.full}} does not make "Kim" an ordinary word.
  const ordinary = ordinaryIn(brief);

  for (const line of brief.split(NEWLINE)) {
    if (!line.includes('{{')) continue;
    for (const [, list, text] of line.matchAll(MARKER_LIST)) {
      const markers = list.match(ONE_MARKER) ?? [], keys = [...new Set(markers.map(keyOf))];
      keys.forEach(key => told.described.add(key));
      const given = statedIn(markers, text);
      for (const [marker, value] of given) addOnce(told.values, marker, value);
      if (keys.length === 1) {
        const named = markers.find(marker => fieldOf(markOf(marker)) === 'name');
        const { name, role } = readMeaning(text, named === undefined, brief, ordinary);
        if (name !== null && named !== undefined && !given.some(([marker]) => marker === named)) addOnce(told.values, named, name);
        if (name !== null) addOnce(told.fixed, keys[0], name);
        if (role !== null && !told.roles.has(keys[0])) told.roles.set(keys[0], role);
        if (SETS_NAME.test(line)) told.settable.add(keys[0]);
      } else if (keys.length === markers.length) {
        jobList(text, keys.length)?.forEach((role, at) => { if (role !== null && !told.roles.has(keys[at])) told.roles.set(keys[at], role); });
      }
    }
  }

  // Such as "Dana ({{lead.full}}, ...)". One name alone could be any word that starts a sentence, so the brief has to use the
  // whole name somewhere, and always the same one.
  for (const match of brief.matchAll(NAME_THEN_MARKER)) {
    const name = withoutOpening(match[1], match.index, brief, ordinary);
    if (name === null || STARTS_WITH_ARTICLE.test(name)) continue;
    const whole = name.includes(' ') ? [name] : [...new Set(Array.from(brief.matchAll(WHOLE_NAME)).filter(found => found[1] === name).map(found => found[0]))];
    // "Shop Manager" is a job when the brief also has "manager".
    if (whole.length === 1 && isSomebody(whole[0], ordinary)) addOnce(told.fixed, keyOf(match[2]), whole[0]);
  }
  // The same for "Crumb Corner ({{org.name}})".
  for (const match of brief.matchAll(FIRM_THEN_MARKER)) {
    const name = withoutOpening(match[1], match.index, brief, ordinary);
    if (name !== null && !STARTS_WITH_ARTICLE.test(name) && !isOrdinaryIn(name, brief)) addOnce(told.values, match[2], name);
  }

  const drawn = Array.from(brief.matchAll(NAMES_DRAWN), match => match[1].toLowerCase());
  told.namesChange = drawn.some(what => what !== 'usernames');
  told.usernamesChange = drawn.some(what => what.includes('usernames'));
  return told;
}

/** Says nothing when the briefs contradict themselves: a name for somebody and also that all names are drawn, or two names. */
function namingOf(id: string, told: readonly Told[], hasNames: boolean): Naming | null {
  const changes = told.some(one => hasNames ? one.namesChange : one.usernamesChange && one.described.has(id));
  const names = told.flatMap(one => one.fixed.get(id) ?? []);
  if (names.length) {
    const longest = names.reduce((best, name) => [...name].length > [...best].length ? name : best);
    // "Dana" and "Dana Brook" are one.
    const isOne = names.every(name => name === longest || longest.split(' ').includes(name));
    return isOne && !changes ? { kind: 'fixed', name: longest } : null;
  }
  return changes && !told.some(one => one.settable.has(id)) ? { kind: 'changes' } : null;
}

// ── Whether it is a name ──

/** Words that begin a sentence and are written large only for that. */
const OPENINGS: ReadonlySet<string> = new Set([
  'about', 'after', 'also', 'and', 'as', 'ask', 'at', 'because', 'before', 'behind', 'between', 'both', 'but', 'by', 'call', 'contact', 'email', 'even', 'every', 'everyone', 'for', 'from',
  'he', 'her', 'here', 'his', 'how', 'if', 'in', 'inside', 'is', 'it', 'its', 'join', 'like', 'mail', 'meet', 'message', 'my', 'near', 'nobody', 'now', 'of', 'on', 'once', 'only', 'or', 'our',
  'outside', 'over', 'see', 'she', 'since', 'so', 'some', 'tell', 'that', 'their', 'then', 'there', 'they', 'this', 'through', 'to', 'today', 'under', 'unless', 'until', 'use', 'visit', 'we',
  'welcome', 'what', 'when', 'where', 'while', 'who', 'why', 'with', 'within', 'without', 'write',
]);
/** Words for what somebody does. A person called Baker is missed by this, which is better than a baker called Baker. */
const JOBS: ReadonlySet<string> = new Set([
  'accountant', 'admin', 'administrator', 'agent', 'analyst', 'apprentice', 'architect', 'assistant', 'attorney', 'author', 'baker', 'buyer', 'captain', 'cashier', 'chef', 'chief', 'clerk',
  'coach', 'consultant', 'contractor', 'cook', 'coordinator', 'customer', 'client', 'designer', 'developer', 'director', 'doctor', 'driver', 'editor', 'employee', 'engineer', 'executive',
  'founder', 'guest', 'head', 'host', 'intern', 'keeper', 'lawyer', 'lead', 'leader', 'librarian', 'maintainer', 'manager', 'member', 'moderator', 'nurse', 'officer', 'operator', 'organiser',
  'organizer', 'owner', 'partner', 'pilot', 'planner', 'president', 'producer', 'programmer', 'receptionist', 'recruiter', 'representative', 'reviewer', 'scientist', 'secretary', 'seller',
  'senior', 'specialist', 'staff', 'supervisor', 'supplier', 'support', 'teacher', 'technician', 'tester', 'trainee', 'treasurer', 'vendor', 'volunteer', 'writer',
]);
const smallWords = (name: string): string[] => name.split(' ').filter(Boolean).map(word => word.toLowerCase());

/** "At Crumb Corner" is Crumb Corner. Null when a word in front may or may not belong to the name. `at` is where it stands. */
function withoutOpening(found: string, at: number, brief: string, ordinary: ReadonlySet<string>): string | null {
  const all = found.split(' ').filter(Boolean);
  let skipped = 0;
  while (skipped < all.length && OPENINGS.has(all[skipped].toLowerCase())) skipped++;
  const rest = all.slice(skipped);
  if (!rest.length) return null;
  const name = rest.join(' ');
  // In the middle of a sentence nobody writes a word large that is not part of it.
  if (rest.length < 2 || rest.length !== all.length || !isOpening(at, brief) || !ordinary.has(rest[0].toLowerCase())) return name;
  // "Support Crumb Corner": how the brief writes it elsewhere tells.
  const bare = rest.slice(1).join(' ');
  const isWritten = (words: string, behind = ''): boolean => Array.from(brief.matchAll(wholeWords(words)))
    .some(match => !isOpening(match.index, brief) && (!behind || !brief.slice(0, match.index).endsWith(`${behind} `)));
  return isWritten(name) ? name : isWritten(bare, rest[0]) ? bare : null;
}

/** Whether a sentence, a line or an item of a list begins here. */
function isOpening(at: number, text: string): boolean {
  let before = at - 1;
  while (before >= 0 && ' \t•*-–"“\'‘('.includes(text[before])) before--;
  return before < 0 || '.!?:;'.includes(text[before]) || NEWLINE.test(text[before]);
}

/** "Shop Manager" is a job and nobody's name, and so is any word that the brief also has in small letters. */
function isSomebody(name: string, ordinary: ReadonlySet<string>): boolean {
  return smallWords(name).every(word => !JOBS.has(word) && !ordinary.has(word));
}

/** One word before a comma can be a name or a job, "Kim, ..." or "Engineer, ...". It is a name when the brief also calls somebody
 *  that in the middle of a sentence, away from the lists. */
function isCalled(name: string, brief: string): boolean {
  return brief.split(NEWLINE).filter(line => !STARTS_A_LIST.test(line)).some(line => Array.from(line.matchAll(wholeWords(name)))
    .some(match => !isOpening(match.index, line) && !ARTICLE_BEFORE.test(line.slice(0, match.index))));
}

/** One form of a person's name. By itself, and as initials or an address, nobody knows how the Arena writes it. */
export function partOf(field: string | null, name: string): string | null {
  switch (field) {
    case 'full': return name.split(' ').filter(Boolean).length > 1 ? name : null;
    case 'first': return name.split(' ').filter(Boolean).length === 1 ? name : partsOfName(name)?.first ?? null;
    case 'last': return partsOfName(name)?.last ?? null;
    default: return null;
  }
}

/** "{{org.name}} and {{org.domain}}: Crumb Corner and crumb.example" gives both. Only when there is one thing for each marker, and
 *  only what can be nothing but a name or an address: "the shop's name" gives nothing. */
function statedIn(markers: readonly string[], text: string): [marker: string, value: string][] {
  const parts = text.split(/,? and |, /).filter(Boolean);
  if (parts.length !== markers.length) return [];
  return markers.map((marker, at): [string, string] => [marker, parts[at]]).filter(([marker, part]) => {
    switch (fieldOf(markOf(marker))) {
      case 'name': return FIRM_NAME.test(part) && !BELONGS_TO.test(part);
      case 'domain': return DOMAIN.test(part);
      default: return false;
    }
  });
}

const NAME_AND_REST = /^(\p{Lu}[\p{L}\p{M}\-]+(?: \p{Lu}[\p{L}\p{M}\-]+)*), (?:who )?(.+)$/u;
const THEN_AN_ADDRESS = new RegExp(`^([^,]+?)(?:,| and) [${WORD_SIGNS}\\-]+\\.[${WORD_SIGNS}]`, 'u');

/** What one card is: "Dana Brook, who runs the shop" is a name and a job; "Engineer, reviews the code" and "the shop manager's name
 *  and email" only a job. */
function readMeaning(text: string, isPerson: boolean, brief: string, ordinary: ReadonlySet<string>): { name: string | null; role: string | null } {
  const named = NAME_AND_REST.exec(text);
  if (named && !STARTS_WITH_ARTICLE.test(text) && !/^\S+\.\S/.test(named[2])) {
    const [, name, rest] = named;
    const isName = isPerson ? isSomebody(name, ordinary) && (name.includes(' ') || isCalled(name, brief)) : !isOrdinaryIn(name, brief);
    // What follows "who" or "the" says what somebody does, whether the word in front is a name or not.
    return { name: isName ? name : null, role: jobOf(isName || /, (?:who|the|an?) /.test(text) ? rest : name) };
  }
  // "Acme and acme.example": the first is what it is, the rest is only its address.
  const addressed = THEN_AN_ADDRESS.exec(text);
  return { name: null, role: jobOf(addressed ? addressed[1] : text) };
}

const COUNT_WORDS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const SEVERAL = new RegExp(`^the (?:other |remaining |last |first )?(${COUNT_WORDS.join('|')})\\b`, 'i');

/** The jobs in a list, one for each marker, or null when the numbers do not match. A part such as "the other two cooks" stands for
 *  two markers. It is not said which is which, so those stay without a job. */
function jobList(text: string, count: number): (string | null)[] | null {
  const bare = text
    .replace(/^(?:the )?(?:user ?names?|names?|handles?|logins?|email addresses|emails?)(?: and (?:user ?names?|names?|handles?|email addresses|emails?))? of /i, '')
    .replace(/,? respectively$/, '');
  const jobs: (string | null)[] = [];
  for (const piece of bare.split(/,? and |, /).filter(Boolean)) {
    if (!/^(?:the|an?) /i.test(piece)) return null;
    const several = SEVERAL.exec(piece);
    if (several) jobs.push(...Array<null>(COUNT_WORDS.indexOf(several[1].toLowerCase()) + 2).fill(null));
    else jobs.push(/^the (?:other|remaining|rest)\b/i.test(piece) ? null : jobOf(piece));
  }
  return jobs.length === count ? jobs : null;
}

/** "the shop manager's name and email address" is "Shop manager". */
function jobOf(text: string): string | null {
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
