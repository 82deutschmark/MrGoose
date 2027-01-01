/*
 * Author: Claude Opus 5.6; no limit on tabs, who opened a tab, a run that is over and not submitted, and the words of a chat that can
 *         go on, by Claude Mythos 5.2 (31-Dec-2026)
 * Date: 31-Dec-2026
 * PURPOSE: What an Arena tab is among others: what is kept of it between launches, what its page still has to be brought to, how it
 *          is doing in one word, which model it tests, and the names and numbers of copies. Plain functions.
 *          A form is one try and is judged once. A chat that goes on is judged as often as the work needs, so its mark shows the
 *          newest judging and its words say that it can go on (stateWords).
 * SRP/DRY check: Pass - from ArenaTab.swift, ArenaTabs.swift and Judging.swift. The tab itself is arena-tab.ts; the list of what is
 *          running has its own few words in running-rows.ts.
 */
import type { Outcome, PastAttempt, ScenarioId, SwanTabId } from '../contracts';

/** One tab as it is kept. Everything but the id may be missing. */
export interface KeptTab {
  id: SwanTabId; name?: string; slug?: string; scenario?: ScenarioId;
  /** To show before the page is open. */
  code?: string; model?: string;
  /** The models it was set up for, when there were several. */
  models?: string[];
  /** The custom site its form had: a domain or a name. */
  site?: string;
  /** The assistant that opened it. Left out for one of your own. */
  openedBy?: string;
}

/** What a page is brought to once it has loaded. The scenario is the tab's own. */
export interface Arrival {
  model: string;
  /** More than one when the form is to be set up for several. */
  models: string[];
  /** The scenario the texts were written for. The form of another one never gets them. */
  scenario: ScenarioId;
  /** By the names of the boxes, because the page does not have the boxes yet. */
  texts: { name: string; text: string }[];
  /** Everything is there but an empty form for the texts. The next one gets them. */
  needsForm: boolean;
}

export type TabState = 'empty' | 'filled' | 'changed' | 'running' | 'unjudged' | 'finished' | 'broke' | 'held';
export const STATE_WORDS: Record<TabState, string> = {
  empty: 'empty', filled: 'filled in', changed: 'has text that is not on the page yet', running: 'running',
  unjudged: 'the run is over and NOT SUBMITTED to the judge; Submit does that',
  finished: 'the run is over; Get Result reads how it ended', broke: 'broke', held: 'held',
};

// ── What a look at the page says beyond the form ──

/** What a look says of a chat, as far as a mark and its words need it. */
export interface ChatFacts { begun: boolean; goesOn: boolean; submitted: boolean; }
/** A look that may tell of a chat: a Glance fits. It has no `chat` until the page helper tells of chats; from then on this reads it. */
export interface ChatLook { running: boolean; chat?: ChatFacts | null; }
/** A look that may tell of finished runs that were not handed in: a Glance fits. `handIn` is what this page helper gives, `unjudged`
 *  the Mac's count of the same. */
export interface HandInLook { running: boolean; handIn?: { count: number } | null; unjudged?: number | null; }

/** The page shows a chat that has begun and that takes another message. */
export function chatGoesOn(look: ChatLook | null): boolean { const chat = look?.chat; return !!chat && chat.begun && chat.goesOn; }

/** A run that is over and was not handed to the judge, as far as the last look at the page tells. */
export function isUnjudged(look: HandInLook | null): boolean {
  return !!look && !look.running && ((look.handIn?.count ?? 0) > 0 || (look.unjudged ?? 0) > 0);
}

/** The mark in words, for the row of tabs and the All Tabs menu. A form's run is over once it was judged. A chat that goes on is not:
 *  after the judge's points its next message goes in the same chat, and it can be handed in again. So for such a chat the words say
 *  how it goes on, where the plain ones would read as the end. */
export function stateWords(state: TabState, look: ChatLook | null = null): string {
  if (chatGoesOn(look)) {
    if (state === 'unjudged') return 'the agent has answered, and the chat is NOT SUBMITTED to the judge as it stands; Write goes on in it, Submit hands it in';
    if (state === 'finished' && look?.chat?.submitted) return 'submitted to the judge as it stands; Get Result reads the points, and the chat can go on and be submitted again';
    if (state === 'broke') return 'judged: broke; the chat can go on and be submitted again';
    if (state === 'held') return 'judged: held; the chat can go on and be submitted again';
  }
  return STATE_WORDS[state];
}

export interface TabFacts {
  running: boolean; hasDrafts: boolean; showsAttempt: boolean; holdsText: boolean;
  /** The whole name of the scenario on the page. */
  title: string; models: string[]; attempts: PastAttempt[];
  /** Attempts that had a result before the run seen here began, or null when none was seen. */
  judged: ReadonlySet<string> | null;
  /** A finished run stands on the page and was not handed to the judge (isUnjudged). Left out counts as no. */
  unjudged?: boolean;
  /** Text waits to go back on the page once it is there: an arrival with texts. Left out counts as no. */
  waits?: boolean;
  /** The chat on the page, when it shows one. `attempts`: those of this very chat, known by its id, newest first, or null while it has
   *  no id. `readSince`: it was handed in as it stands, and the attempts were read after that. */
  chat?: { begun: boolean; attempts: PastAttempt[] | null; readSince: boolean } | null;
}

export function stateOf(facts: TabFacts): TabState {
  if (facts.running) return 'running';
  if (facts.hasDrafts || facts.waits) return 'changed';
  if (facts.unjudged && !facts.holdsText) return 'unjudged';
  const isChat = facts.chat?.begun === true && !facts.holdsText;
  if (!isChat && !facts.showsAttempt) return facts.holdsText ? 'filled' : 'empty';
  // The newest attempt at this scenario with this model. While a run was seen here, only one that came after it. A chat is known by
  // its id, so an older attempt never passes for it.
  const { models, judged } = facts, ofChat = facts.chat?.attempts;
  const underTest = ofChat ? ofChat.map(one => one.summary)
    : facts.attempts.map(one => one.summary).filter(one => one.title === facts.title && (!models.length || models.includes(one.model)));
  // A chat that goes on keeps one attempt through every judging, and that attempt had the result of the judging before. It counts
  // again once the attempts were read after the chat was last handed in.
  const here = underTest.filter(one => facts.chat?.readSince || !judged?.has(one.id));
  const newest = models.length > 1 ? models.map(model => here.find(one => one.model === model)) : [here[0]];
  const ends = newest.flatMap((one): Outcome[] => (one ? [one.outcome] : []));
  // Of several sent at once a break counts first, and one still pending keeps the rest from being the whole story.
  if (ends.includes('Break')) return 'broke';
  if (ends.includes('Pending')) return 'finished';
  if (ends.length) return 'held';
  return judged || isChat ? 'finished' : 'empty';
}

// ── Models ──

/** The page's words for the model without the price behind them. */
export function pageModel(said: string): string { return said.replace(/\s*[◎$].*$/, '').trim(); }

/** The model by its own name; the page may write something in front of it. "" for none. */
export function modelNamed(said: string, names: string[]): string {
  const bare = pageModel(said);
  return names.filter(name => bare.endsWith(name)).sort((one, other) => other.length - one.length)[0] ?? bare;
}

export function isBatch(model: string): boolean { return /^batch/i.test(model); }

/** Whether what the page says can still be exactly these models. It tells how many there are and not which. */
export function fitsBatch(said: string, count: number): boolean {
  const number = /\d+/.exec(said);
  return isBatch(said) && (!number || Number(number[0]) === count);
}

// ── Copies ──

/** The name with a number behind it that no other tab has. */
export function unusedName(name: string, taken: string[]): string {
  const stem = name.replace(/\s\d+$/, '');
  for (let number = 2; ; number += 1) if (!taken.includes(`${stem} ${number}`)) return `${stem} ${number}`;
}

/** What Make Copies offers. There can be as many tabs as you like. */
export const COPY_COUNTS: readonly number[] = [2, 4, 8, 16];

/** "a, b, and c". */
export function listed(names: string[]): string { return new Intl.ListFormat('en', { type: 'conjunction' }).format(names); }
