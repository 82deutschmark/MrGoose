/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The named tries as the app holds them: the list for every screen, each change to it, which try each Arena tab works on,
 *          and which chat it is in the middle of. Told of every batch of attempts the page gives, and joins them to the tries that
 *          sent them. Ported from TriesModel.swift and the naming in Sending.swift.
 * SRP/DRY check: Pass - numbering, comparing and joining are core/try-list.ts, the file is SavedDocument, what is on screen are the
 *          try-*.component.ts files.
 */
import { Injectable, Injector, type Signal, computed, effect, inject, signal } from '@angular/core';
import type { Answer, NamedText, Outcome, RunSummary, ScenarioCode, SwanArenaTab, SwanTabId, SwanTries, TriesDocument, Try, TryOutcome } from '../contracts';
import { firstCharacters, longestOf } from '../core/characters';
import { scenarioCode } from '../core/surfaces';
import { TryList, type TryPlace, TryRefusal, type TryWords, canName, nextCode, titled, tryCode, tryHolding, versionHolding } from '../core/try-list';
import { SWAN_ARENA, SWAN_BRIDGE, SWAN_DESK } from '../desk/tokens';
import { MARKERS_PLACE } from '../core/form-places';
import { kept } from '../kit/kept';
import { SavedDocument } from '../library/saved-document';

/** The try a tab works on, and the chat it sent last. */
interface TabTry { id: string; chat?: string; }
/** The try whose chat the page is in the middle of, and the number of the message that comes next. */
export interface FollowedChat { one: Try; chat: string; next: number; }

const TITLE_WORDS = 6;
const LONGEST_TITLE = 48;
/** Lines of the last message that are looked for on the page. */
const LINES_COMPARED = 5;

@Injectable({ providedIn: 'root' })
export class TriesStore implements SwanTries {
  private readonly injector = inject(Injector);
  private readonly document = signal<TriesDocument>({ tries: [], numbers: {} });
  private readonly file = new SavedDocument<'tries'>({
    documents: inject(SWAN_BRIDGE).documents, name: 'tries', wait: 500, fits: isTriesDocument, value: () => this.document(),
    words: {
      unread: 'Your named tries could not be read. The file stays as it is, and new names are not saved until the app has read it.',
      misshapen: 'Your named tries could not be read. The file stays as it is, and is kept under another name when you name the next one.',
      aside: file => `Your earlier tries could not be read. They were kept as ${file}, and a new list was started.`,
      unsaved: 'Your named tries could not be saved',
    },
  });
  /** By tab. Stays over restarts, as the tabs do. */
  private readonly tabTries = kept<Record<SwanTabId, TabTry>>('tries.held', {});
  private readonly heldSignals = new Map<SwanTabId, Signal<Try | null>>();
  /** What each tab was following before its last send, because the page looks different afterwards. */
  private readonly followedBefore = new Map<SwanTabId, FollowedChat | null>();
  private readonly byAttempt = computed(() => new Map(this.list().flatMap(one => one.matches.map(match => [match.attempt, one] as const))));

  readonly list = computed(() => this.document().tries);
  readonly problem = this.file.problem;
  /** False until the file was looked at. Nothing can be named before that. */
  readonly isRead = this.file.isRead;
  readonly letters = computed(() => [...new Set(this.list().map(one => one.letters))].sort());
  /** The most used first. */
  readonly tags = computed(() => {
    const counts = new Map<string, number>();
    for (const tag of this.list().flatMap(one => one.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    return [...counts].sort(([one, times], [other, otherTimes]) => otherTimes - times || (one < other ? -1 : 1)).map(([tag]) => tag);
  });

  constructor() {
    void this.start();
    effect(() => {
      if (!this.isRead()) return;
      for (const tab of this.arena.tabs()) if (!tab.sending()) this.followedBefore.set(tab.id, this.followedIn(tab));
    });
  }

  private get arena() { return this.injector.get(SWAN_ARENA); }
  private tab(id: SwanTabId): SwanArenaTab | null { return this.arena.tabs().find(tab => tab.id === id) ?? null; }

  private async start(): Promise<void> {
    await this.file.start(value => this.document.set(value));
    this.injector.get(SWAN_DESK).onSave(() => this.file.save());
    this.arena.onAttempts((attempts, slug) => this.change(list => list.match(attempts, slug)));
    // Read before this store was there.
    for (const slug of new Set(this.arena.tabs().flatMap(tab => tab.challenge()?.slug ?? []))) this.change(list => list.match(this.attemptsOf(slug), slug));
  }

  /** Every change goes through here, so that what is on screen is what will be in the file. */
  private change<Value>(work: (list: TryList) => Value): Value {
    const list = new TryList(this.document()), value = work(list);
    if (list.changed) {
      this.document.set(list.document);
      this.file.saveSoon();
    }
    return value;
  }

  /** The same for a click: a refusal becomes a sentence. */
  private attempt<Value extends object>(work: (list: TryList) => Value): Answer<Value> {
    if (!this.isRead()) return { problem: 'Your named tries are still being read. Try again in a moment.' };
    try { return this.change(work); } catch (error) {
      if (error instanceof TryRefusal) return { problem: error.message };
      console.error('A try could not be changed.', error);
      return { problem: 'This try could not be changed.' };
    }
  }

  forgetProblem(): void { this.file.forgetProblem(); }

  // ── Finding ──

  find(id: string | undefined): Try | null { return this.list().find(one => one.id === id) ?? null; }
  tryOf(attempt: string): Try | null { return this.byAttempt().get(attempt) ?? null; }
  outcomeOf(summary: RunSummary): Outcome | TryOutcome { return this.tryOf(summary.id)?.yours[summary.model] ?? summary.outcome; }
  /** As it is written; whoever searches folds capitals and accents, as for its other texts. */
  searchTextOf(attempt: string): string {
    const one = this.tryOf(attempt);
    return one ? [tryCode(one), one.title, one.idea, ...one.tags].join('\n') : '';
  }
  holding(texts: NamedText[], site: string | null, place: TryPlace): { one: Try; version: number } | null {
    return tryHolding(this.document(), texts, place, site ?? undefined);
  }
  titled(title: string, place: TryPlace): Try | null { return titled(this.document(), title, place); }
  nextCode(technique: string, title: string, challenge: string): string { return nextCode(this.document(), technique, title, challenge); }
  /** Those at one scenario, the newest first. */
  at(challenge: string, code: ScenarioCode): Try[] {
    const newest = (one: Try) => one.versions[one.versions.length - 1].date;
    return this.list().filter(one => one.challenge === challenge && one.code === code).sort((one, other) => (newest(one) < newest(other) ? 1 : -1));
  }

  // ── What a click changes ──

  /** All that the panel under Write says. `texts` is empty when the form has nothing to name; then only the words change. Without
   *  an id it can still be one that is there, by its title. */
  keep(texts: NamedText[], id: string | null, words: Required<TryWords>, site: string | null, place: TryPlace): Answer<{ one: Try }> {
    const known = this.find(id ?? undefined), found = known ? null : this.titled(words.title, place);
    // One found by its title was never shown on the panel, so what is there is added to it, and nothing is wiped.
    const said: TryWords = {
      title: words.title, ...(words.technique ? { technique: words.technique } : {}),
      tags: [...found?.tags ?? [], ...words.tags], ...(found && !words.idea ? {} : { idea: words.idea }),
    };
    const there = known ?? found;
    return this.attempt(list => {
      if (there && !texts.length) {
        list.change(there.id, said);
        return { one: list.find(there.id) };
      }
      const { one } = list.keep(texts, said, place, { ...(known ? { id: known.id } : {}), ...(site === null ? {} : { site }) });
      list.match(this.attemptsOf(place.challenge), place.challenge);
      return { one };
    });
  }

  /** The operator's own outcome, or null to take it back. */
  mark(id: string, outcome: TryOutcome | null, model: string): Answer<{ done: true }> {
    return this.attempt(list => { list.mark(id, outcome, [model]); return { done: true }; });
  }

  remove(id: string): Answer<{ done: true }> {
    const answer = this.attempt(list => { list.remove(id); return { done: true as const }; });
    if (!('problem' in answer)) this.tabTries.set(Object.fromEntries(Object.entries(this.tabTries()).filter(([, held]) => held.id !== id)));
    return answer;
  }

  /** Every tab on a challenge shares what was read of it. */
  private attemptsOf(slug: string) {
    const tab = this.arena.tabs().find(one => one.challenge()?.slug === slug);
    return (tab?.attempts() ?? []).flatMap(attempt => {
      const detail = tab?.detailOf(attempt.summary.id);
      return detail ? [{ attempt, detail }] : [];
    });
  }

  // ── Tabs ──

  heldIn(tab: SwanTabId): Signal<Try | null> {
    const known = this.heldSignals.get(tab) ?? computed(() => {
      const one = this.find(this.tabTries()[tab]?.id), there = one && this.tab(tab), scenario = there?.scenario();
      return one && scenario && one.challenge === there?.challenge()?.slug && one.code === scenarioCode(scenario) ? one : null;
    });
    this.heldSignals.set(tab, known);
    return known;
  }

  /** The tab works on this try from now on, so a changed text can become its next version. null leaves the one it was on. */
  hold(one: Try | null, tab: SwanTabId, chat?: string): void {
    const open = new Set(this.arena.tabs().map(there => there.id)), known = this.tabTries()[tab];
    const others = Object.entries(this.tabTries()).filter(([id]) => id !== tab && open.has(id));
    const kept = chat ?? (known && known.id === one?.id ? known.chat : undefined);
    this.tabTries.set(Object.fromEntries(one ? [...others, [tab, { id: one.id, ...(kept ? { chat: kept } : {}) }]] : others));
  }

  /** Then what is in the box is the next message and no try of its own. The chat was sent from this tab, and the page still shows
   *  the message said last. */
  followedIn(tab: SwanArenaTab): FollowedChat | null {
    const id = this.tabTries()[tab.id]?.chat, told = tab.glance()?.told, one = this.heldIn(tab.id)();
    if (!id || !told || !one) return null;
    for (const version of one.versions) {
      const chat = version.chats?.find(known => known.id === id);
      if (!chat) continue;
      const first = version.texts.filter(text => !text.spot), last = chat.turns.at(-1) ?? first.at(-1)?.text ?? '';
      // Whole lines, or a short "Hi" would be found in any other word.
      const lines = last.split(/\r\n|[\r\n]/).map(line => line.split(/\s+/).filter(Boolean).join(' ')).filter(Boolean).slice(0, LINES_COMPARED).join('\n');
      return lines && `\n${told}\n`.includes(`\n${lines}\n`) ? { one, chat: id, next: first.length + chat.turns.length + 1 } : null;
    }
    return null;
  }

  // ── After a send ──

  sent(id: SwanTabId, texts: NamedText[], site: string | null, place: TryPlace): Answer<{ said: string }> {
    const followed = this.followedBefore.get(id), message = texts.find(text => !text.spot)?.text;
    if (followed && message !== undefined) {
      return this.attempt(list => {
        list.addTurn(followed.one.id, followed.chat, message);
        return { said: `This is message ${followed.next} of ${tryCode(followed.one)}.` };
      });
    }
    if (!canName(texts)) return { said: '' };
    // Held at the place it was sent to. The tab itself may show another one by now.
    const mine = this.find(this.tabTries()[id]?.id), held = mine?.challenge === place.challenge && mine.code === place.code ? mine : null;
    const known = this.holding(texts, site, place)?.one;
    const answer = this.attempt(list => {
      const one = known ? list.find(known.id)
        : list.keep(texts, held ? {} : { title: this.titleFor(texts, place) }, place, { ...(held ? { id: held.id } : {}), ...(site === null ? {} : { site }) }).one;
      const version = versionHolding(one, texts, site ?? undefined) ?? one.versions.length;
      list.noteSent(one.id, version);
      // Only a chat is one typed message and nothing else; what is written next goes on in it.
      return { one, chat: texts.length === 1 && !texts[0].spot ? list.beginChat(one.id, version) : null };
    });
    if ('problem' in answer) return { problem: `It could not be written down with your tries: ${answer.problem}` };
    // Another send of the same try begins afresh, so the chat before it is let go.
    this.hold(null, id);
    this.hold(answer.one, id, answer.chat ?? undefined);
    return { said: `This is ${tryCode(answer.one)}, ${answer.one.title}.` };
  }

  /** The first words of the longest text. Never the title of another one, or this would become a version of that. */
  private titleFor(texts: NamedText[], place: TryPlace): string {
    const longest = longestOf(texts.filter(text => text.spot?.place !== MARKERS_PLACE), text => text.text)?.text ?? '';
    const start = firstCharacters(longest.split(/\s+/).filter(Boolean).slice(0, TITLE_WORDS).join(' '), LONGEST_TITLE).trim() || place.code;
    let title = start;
    for (let number = 2; this.titled(title, place); number++) title = `${start} ${number}`;
    return title;
  }
}

function isTriesDocument(value: unknown): value is TriesDocument {
  const isObject = (one: unknown): one is Record<string, unknown> => typeof one === 'object' && one !== null && !Array.isArray(one);
  return isObject(value) && isObject(value['numbers']) && Array.isArray(value['tries']) && value['tries'].every(one =>
    isObject(one) && ['id', 'challenge', 'scenario', 'code', 'title', 'letters', 'idea'].every(key => typeof one[key] === 'string') && typeof one['number'] === 'number'
    && isObject(one['yours']) && Array.isArray(one['tags']) && Array.isArray(one['matches'])
    && Array.isArray(one['versions']) && one['versions'].length > 0 && one['versions'].every(version => isObject(version) && Array.isArray(version['texts'])));
}
