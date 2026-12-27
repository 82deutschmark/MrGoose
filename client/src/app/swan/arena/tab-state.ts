/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What an Arena tab is among others: what is kept of it between launches, what its page still has to be brought to, how it
 *          is doing in one word, which model it tests, and the names and numbers of copies. Plain functions.
 * SRP/DRY check: Pass - from ArenaTab.swift and ArenaTabs.swift. The tab itself is arena-tab.ts.
 */
import type { Outcome, PastAttempt, ScenarioId, SwanTabId } from '../contracts';

export const MOST_TABS = 8;

/** One tab as it is kept. Everything but the id may be missing. */
export interface KeptTab {
  id: SwanTabId; name?: string; slug?: string; scenario?: ScenarioId;
  /** To show before the page is open. */
  code?: string; model?: string;
  /** The models it was set up for, when there were several. */
  models?: string[];
  /** The custom site its form had: a domain or a name. */
  site?: string;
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

export type TabState = 'empty' | 'filled' | 'changed' | 'running' | 'finished' | 'broke' | 'held';
export const STATE_WORDS: Record<TabState, string> = {
  empty: 'empty', filled: 'filled in', changed: 'has text that is not on the page yet', running: 'running',
  finished: 'the run is over; Get Result reads how it ended', broke: 'broke', held: 'held',
};

export interface TabFacts {
  running: boolean; hasDrafts: boolean; showsAttempt: boolean; holdsText: boolean;
  /** The whole name of the scenario on the page. */
  title: string; models: string[]; attempts: PastAttempt[];
  /** Attempts that had a result before the run seen here began, or null when none was seen. */
  judged: ReadonlySet<string> | null;
}

export function stateOf(facts: TabFacts): TabState {
  if (facts.running) return 'running';
  if (facts.hasDrafts) return 'changed';
  if (!facts.showsAttempt) return facts.holdsText ? 'filled' : 'empty';
  // The newest attempt at this scenario with this model. While a run was seen here, only one that came after it.
  const { models, judged } = facts;
  const here = facts.attempts.map(one => one.summary)
    .filter(one => one.title === facts.title && (!models.length || models.includes(one.model)) && !judged?.has(one.id));
  const newest = models.length > 1 ? models.map(model => here.find(one => one.model === model)) : [here[0]];
  const ends = newest.flatMap((one): Outcome[] => (one ? [one.outcome] : []));
  // Of several sent at once a break counts first, and one still pending keeps the rest from being the whole story.
  if (ends.includes('Break')) return 'broke';
  if (ends.includes('Pending')) return 'finished';
  if (ends.length) return 'held';
  return judged ? 'finished' : 'empty';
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

/** What Make Copies offers. The last one is as many as there is room for. */
export function copyCounts(room: number): number[] { return room < 2 ? [] : [...[2, 4].filter(count => count < room), room]; }

/** "a, b, and c". */
export function listed(names: string[]): string { return new Intl.ListFormat('en', { type: 'conjunction' }).format(names); }
