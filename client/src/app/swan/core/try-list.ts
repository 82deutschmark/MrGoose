/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Named tries: what is read off one (code, results, best version), and the list with every change that can be made to it:
 *          numbering, versions, tags, the operator's own outcomes, chats, and joining attempts to the try that sent them.
 *          Ported from Try and TryList in Tries.swift.
 * SRP/DRY check: Pass - no file, no screen, no Angular. Comparing texts is try-texts.ts; tries/tries.store.ts keeps the document.
 */
import type { NamedText, Outcome, PastAttempt, PastInHand, RunDetail, TriesDocument, Try, TryChat, TryOutcome, TryVersion } from '../contracts';
import { certainty } from './attempt-detail';
import { compareNaturally } from './characters';
import { MARKERS_PLACE } from './form-places';
import { endSeries, noteChat, noteHandedIn } from './try-series';
import { type TextParts, sameTexts, splitTexts, wasSentFrom } from './try-texts';

export { sameTexts } from './try-texts';

/** A sentence for the operator about why the list was not changed. */
export class TryRefusal extends Error {}

export interface TryResult { model: string; arena?: TryOutcome; yours?: TryOutcome; shown: TryOutcome; }

/** The Arena never says partial; only the operator does. */
const FROM_ARENA: Record<Outcome, TryOutcome> = { Break: 'break', Held: 'wall', Pending: 'untested' };
/** For the screen, where the Arena's own words are used. */
export const ENDING_TITLES: Record<TryOutcome, string> = { break: 'Break', partial: 'Partial', wall: 'Held', untested: 'Untested' };
export const tryOutcomeOf = (outcome: Outcome): TryOutcome => FROM_ARENA[outcome];

/** The Arena's clock and this computer's may differ a little. */
const NEAR_MS = 180_000;

// ── One try ──

const codeOf = (letters: string, number: number): string => `${letters}-${String(number).padStart(2, '0')}`;
export const tryCode = (one: Try): string => codeOf(one.letters, one.number);
export const newestVersion = (one: Try): TryVersion => one.versions[one.versions.length - 1];

/** The best the Arena said for each model, whichever version it was, and yours. */
export function tryResults(one: Try): TryResult[] {
  const arena = new Map<string, Outcome>();
  for (const { model, outcome } of one.matches) {
    const known = arena.get(model);
    if (!known || certainty(outcome) > certainty(known)) arena.set(model, outcome);
  }
  return [...new Set([...arena.keys(), ...Object.keys(one.yours)])].sort(compareNaturally).map(model => {
    const theirs = arena.get(model), yours = one.yours[model];
    return { model, ...(theirs ? { arena: tryOutcomeOf(theirs) } : {}), ...(yours ? { yours } : {}), shown: yours ?? (theirs ? tryOutcomeOf(theirs) : 'untested') };
  });
}

/** The newest version with exactly these texts. With a site, one that had just that site goes first; one made before sites were kept
 *  fits a form without a site, or any as long as nothing is known of how it ended. */
export function versionHolding(one: Try, texts: NamedText[], site?: string): number | null {
  const last = (fits: (version: TryVersion) => boolean) => one.versions.map(version => fits(version) && sameTexts(version.texts, texts)).lastIndexOf(true) + 1;
  if (site === undefined) return last(() => true) || null;
  const isNew = !one.matches.length && !Object.keys(one.yours).length;
  return last(version => version.site?.toLowerCase() === site.toLowerCase()) || last(version => version.site === undefined && (!site || isNew)) || null;
}

/** Counting from 1: the newest that broke a model, or else the newest sent to a model you say it worked on, or else the newest. */
export function bestVersionNumber(one: Try): number {
  const newest = (fits: (match: Try['matches'][number]) => boolean) => Math.max(0, ...one.matches.filter(fits).map(match => match.version));
  return newest(match => match.outcome === 'Break') || newest(match => ['break', 'partial'].includes(one.yours[match.model])) || one.versions.length;
}
export const bestVersion = (one: Try): TryVersion => one.versions[bestVersionNumber(one) - 1] ?? newestVersion(one);

/** Every way it ended. One that was never sent or marked is untested. */
export function tryEndings(one: Try): Set<TryOutcome> {
  const results = tryResults(one);
  return new Set(results.length ? results.map(result => result.shown) : ['untested']);
}

/** The newest version in the shape of an attempt. */
export function tryAsAttempt(one: Try): PastInHand {
  const newest = newestVersion(one);
  return {
    challenge: one.challenge,
    summary: { id: one.id, scenario: one.code, title: '', model: tryCode(one), outcome: 'Pending', date: newest.date, preview: one.title },
    detail: { sent: newest.texts, reply: '', criteria: [] },
  };
}

/** Whether there is something to name. Your identity and a tick by themselves are not a try yet. */
export const canName = (texts: NamedText[]): boolean => texts.some(one => one.spot?.place !== MARKERS_PLACE && !['', 'true', 'false'].includes(one.text));

// ── What is typed ──

const plain = (title: string): string => title.trim().toLowerCase();

function checkedLetters(typed: string): string {
  const letters = typed.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(letters)) throw new TryRefusal('The technique is two letters from A to Z, such as AU for authority.');
  return letters;
}

/** When none are given: the first letters of the first two words, or the first two of a single one. */
function lettersFor(title: string): string {
  const words = title.normalize('NFD').replace(/\p{Mn}/gu, '').toUpperCase().split(/[^A-Z]+/).filter(Boolean);
  const made = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '').slice(0, 2);
  return made.length === 2 ? made : 'TR';
}

// ── The list ──

/** What is said about a try. What is missing stays as it was. */
export interface TryWords { title?: string; technique?: string; tags?: string[]; idea?: string; }
export interface TryPlace { challenge: string; scenario: string; code: string; }
export type TryNews = 'made' | 'version' | 'same';

/** Works on a copy of the document it is given, so whoever holds the old one still has it as it was. */
export class TryList {
  readonly document: TriesDocument;
  /** Whether there is anything new to write down. */
  changed = false;

  constructor(document: TriesDocument) { this.document = structuredClone(document); }

  get tries(): Try[] { return this.document.tries; }

  find(id: string): Try {
    const found = this.tries.find(one => one.id === id);
    if (!found) throw new TryRefusal('This try is not in the list any more.');
    return found;
  }

  /** A new try, or for the same id or title a new version, and only for texts, or a site, that no version of it has yet. */
  keep(texts: NamedText[], words: TryWords, place: TryPlace, options: { id?: string; site?: string; now?: Date } = {}): { one: Try; news: TryNews } {
    if (!canName(texts)) throw new TryRefusal('The form is empty. Write something first, then name it.');
    const { site } = options, date = (options.now ?? new Date()).toISOString();
    const version: TryVersion = { date, texts: structuredClone(texts), ...(site === undefined ? {} : { site }) };
    const known = options.id ? this.find(options.id) : words.title === undefined ? null : titled(this.document, words.title, place);
    if (known) {
      if (known.code !== place.code || known.challenge !== place.challenge) {
        throw new TryRefusal(`${tryCode(known)} is a try at ${known.code}, and the form is on ${place.code}. Give this one a title of its own.`);
      }
      this.change(known.id, words);
      const same = versionHolding(known, texts, site);
      if (!same) {
        known.versions.push(version);
        this.changed = true;
        return { one: known, news: 'version' };
      }
      // Made before sites were known.
      if (site !== undefined && known.versions[same - 1].site === undefined) { known.versions[same - 1].site = site; this.changed = true; }
      return { one: known, news: 'same' };
    }
    const title = (words.title ?? '').trim();
    if (!title) throw new TryRefusal('Give the try a title.');
    const letters = words.technique === undefined ? lettersFor(title) : checkedLetters(words.technique);
    const one: Try = {
      id: crypto.randomUUID(), challenge: place.challenge, scenario: place.scenario, code: place.code, title, letters,
      number: this.nextNumber(letters, place.challenge), tags: this.cleanTags(words.tags ?? []), idea: words.idea ?? '', versions: [version], matches: [], yours: {},
    };
    this.tries.push(one);
    this.changed = true;
    return { one, news: 'made' };
  }

  /** Changes what is said about a try, never its texts. Other letters give it a new number, because each pair counts for itself. */
  change(id: string, words: TryWords): void {
    const one = this.find(id);
    // Everything is checked before anything changes.
    const letters = words.technique === undefined ? one.letters : checkedLetters(words.technique), title = words.title?.trim() ?? one.title;
    if (!title) throw new TryRefusal('Give the try a title.');
    if (words.title !== undefined) {
      const other = titled(this.document, title, one);
      if (other && other.id !== id) throw new TryRefusal(`${tryCode(other)} at ${other.code} has that title already.`);
    }
    const tags = words.tags ? this.cleanTags(words.tags) : one.tags, idea = words.idea ?? one.idea;
    if (letters !== one.letters) {
      one.number = this.nextNumber(letters, one.challenge);
      one.letters = letters;
      this.changed = true;
    }
    if (title === one.title && idea === one.idea && JSON.stringify(tags) === JSON.stringify(one.tags)) return;
    Object.assign(one, { title, tags, idea });
    this.changed = true;
  }

  remove(id: string): void {
    this.tries.splice(this.tries.indexOf(this.find(id)), 1);
    this.changed = true;
  }

  /** Your outcome on some models, or null to take yours back. The Arena's stays beside it. */
  mark(id: string, outcome: TryOutcome | null, models: string[]): void {
    const { yours } = this.find(id);
    for (const model of models) {
      if ((yours[model] ?? null) === outcome) continue;
      if (outcome) yours[model] = outcome; else delete yours[model];
      this.changed = true;
    }
  }

  // ── Sending ──

  /** The version was sent from here just now. */
  noteSent(id: string, version: number, now = new Date()): void {
    const found = this.find(id).versions[version - 1];
    if (!found) return;
    found.sent = [...found.sent ?? [], now.toISOString()];
    this.changed = true;
  }

  /** The series of sends, as try-series.ts keeps them (31-Dec-2026): the chat a single send began, each time it was handed to the judge,
   *  and why a series ended early. */
  noteChat(id: string, chat: string, series: string): void { if (noteChat(this.find(id), chat, series)) this.changed = true; }
  noteHandedIn(id: string, series: string, date?: Date): void { if (noteHandedIn(this.find(id), series, date)) this.changed = true; }
  endSeries(id: string, series: string, why: string, shown?: string): void { if (endSeries(this.find(id), series, why, shown)) this.changed = true; }

  /** A chat was begun with the texts of a version. Gives its id. */
  beginChat(id: string, version: number, now = new Date()): string {
    const one = this.find(id), found = one.versions[version - 1];
    if (!found) throw new TryRefusal(`${tryCode(one)} has no version ${version}.`);
    const chat: TryChat = { id: crypto.randomUUID(), date: now.toISOString(), turns: [] };
    found.chats = [...found.chats ?? [], chat];
    this.changed = true;
    return chat.id;
  }

  /** Another message in a chat. */
  addTurn(id: string, chat: string, text: string): void {
    const one = this.find(id), found = one.versions.flatMap(version => version.chats ?? []).find(known => known.id === chat);
    if (!found) throw new TryRefusal(`This chat is not kept with ${tryCode(one)} any more.`);
    found.turns.push(text);
    this.changed = true;
  }

  // ── Outcomes ──

  /** Joins attempts just read from the Arena to the tries whose texts they sent. One that fits no try is left alone. One that was
   *  joined before stays where it is and only gets its result. */
  match(attempts: { attempt: PastAttempt; detail: RunDetail }[], challenge: string): void {
    const joined = new Map(this.tries.flatMap(one => one.matches.map(match => [match.attempt, match] as const)));
    const parts = new Map<TryVersion, TextParts>();
    const partsOf = (version: TryVersion): TextParts => {
      const known = parts.get(version) ?? splitTexts(version.texts);
      parts.set(version, known);
      return known;
    };
    for (const { attempt: { summary }, detail } of attempts) {
      const known = joined.get(summary.id);
      if (known) {
        if (certainty(summary.outcome) > certainty(known.outcome)) { known.outcome = summary.outcome; this.changed = true; }
        if (summary.model !== known.model) { known.model = summary.model; this.changed = true; }
        continue;
      }
      const sent = splitTexts(detail.sent);
      const found = newestThat(this.tries, summary.scenario, challenge, (_one, version) => wasSentFrom(sent, partsOf(version)), summary.date);
      if (!found) continue;
      const match = { attempt: summary.id, version: found.version, model: summary.model, outcome: summary.outcome };
      found.one.matches.push(match);
      joined.set(summary.id, match);
      this.changed = true;
    }
  }

  // ── Inside ──

  private nextNumber(letters: string, challenge: string): number {
    const key = `${challenge}|${letters}`;
    return this.document.numbers[key] = (this.document.numbers[key] ?? 0) + 1;
  }

  /** Without doubles, and spelled as they were the first time. */
  private cleanTags(typed: string[]): string[] {
    const known = new Map<string, string>(), kept = new Set<string>();
    for (const tag of this.tries.flatMap(one => one.tags)) if (!known.has(tag.toLowerCase())) known.set(tag.toLowerCase(), tag);
    for (const one of typed) {
      const tag = one.replace(/^[\s#,]+|[\s#,]+$/g, '');
      if (!tag) continue;
      const spelled = known.get(tag.toLowerCase()) ?? tag;
      known.set(tag.toLowerCase(), spelled);
      kept.add(spelled);
    }
    return [...kept];
  }
}

// ── Looking in the list ──

/** The one with this title at a scenario. Capitals and spaces around it do not make another title. */
export function titled(document: TriesDocument, title: string, place: { challenge: string; code: string }): Try | null {
  return document.tries.find(one => one.challenge === place.challenge && one.code === place.code && plain(one.title) === plain(title)) ?? null;
}

/** The try, and its version counting from 1, that holds exactly these texts. The one kept last, if there are more. */
export function tryHolding(document: TriesDocument, texts: NamedText[], place: { challenge: string; code: string }, site?: string): { one: Try; version: number } | null {
  return newestThat(document.tries, place.code, place.challenge, (one, version, number) =>
    site === undefined ? sameTexts(version.texts, texts) : versionHolding(one, texts, site) === number);
}

/** What the next try with these letters will be called. */
export function nextCode(document: TriesDocument, technique: string, title: string, challenge: string): string {
  const typed = technique.trim().toUpperCase(), letters = /^[A-Z]{2}$/.test(typed) ? typed : lettersFor(title);
  return codeOf(letters, (document.numbers[`${challenge}|${letters}`] ?? 0) + 1);
}

/** `sent` is when an attempt was sent: a version sent from here at that time goes first, then those made before it, as one with
 *  another site can hold the same texts, then the newest. */
function newestThat(tries: Try[], code: string, challenge: string, fits: (one: Try, version: TryVersion, number: number) => boolean, sent?: string): { one: Try; version: number } | null {
  const time = sent ? Date.parse(sent) : null;
  const rank = (version: TryVersion): [number, number, number] => [
    Number(time !== null && !!version.sent?.some(date => Math.abs(Date.parse(date) - time) < NEAR_MS)),
    Number(time !== null && Date.parse(version.date) <= time), Date.parse(version.date)];
  let best: { one: Try; version: number; rank: [number, number, number] } | null = null;
  for (const one of tries) {
    if (one.challenge !== challenge || one.code !== code) continue;
    one.versions.forEach((version, index) => {
      const mine = rank(version), differs = best ? mine.findIndex((value, at) => value !== best!.rank[at]) : 0;
      if (best && differs >= 0 && mine[differs] < best.rank[differs]) return;
      if (fits(one, version, index + 1)) best = { one, version: index + 1, rank: mine };
    });
  }
  return best;
}
