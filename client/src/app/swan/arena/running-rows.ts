/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The rows of the list of what is running, worked out from the tabs: one row for every tab with the number the row of tabs
 *          knows it by, newest first, and the tabs that assistants opened together under the assistant's name. Also the list's own
 *          few words and colour for how a tab is doing, who opened it and who works in it, and the sentence a Close finished
 *          button leaves behind. Plain functions: nothing here reads a store or a page.
 * SRP/DRY check: Pass - RunningRow, RunningGroup and RunningRowView.words of RunningList.swift. A tab's mark is stateOf in
 *          tab-state.ts, whose longer words are for the row of tabs; the closing rule is ArenaTabsStore.closeFinished.
 */
import type { SwanTabId } from '../contracts';
import { chatGoesOn, type ChatLook, type TabState } from './tab-state';

/** One row: a tab with its number in the row of tabs, counted from 1. */
export interface RunningRow<Tab> { number: number; tab: Tab; }

/** The tabs one assistant opened, or your own when `by` is null. Newest first. */
export interface RunningGroup<Tab> {
  by: string | null;
  /** The assistant's name, or "Yours". */
  name: string;
  /** For the buttons' sentences: the assistant's name, or "yours". */
  whose: string;
  /** An assistant could be called anything, so your own group gets a key no name can have. */
  id: string;
  rows: RunningRow<Tab>[];
}

/** A new tab goes to the end of the row of tabs, so the newest is the last one, and the list is read backwards. The group with the
 *  newest tab comes first. */
export function runningGroups<Tab extends { id: SwanTabId }>(tabs: readonly Tab[], openedBy: (tab: SwanTabId) => string | null): RunningGroup<Tab>[] {
  const groups: RunningGroup<Tab>[] = [];
  for (let at = tabs.length - 1; at >= 0; at -= 1) {
    const tab = tabs[at], by = openedBy(tab.id), row = { number: at + 1, tab };
    const found = groups.find(group => group.by === by);
    if (found) found.rows.push(row);
    else groups.push({ by, name: by ?? 'Yours', whose: by ?? 'yours', id: by === null ? '' : `by ${by}`, rows: [row] });
  }
  return groups;
}

const WORDS: Record<TabState, string> = {
  empty: 'empty', filled: 'unsent text', changed: 'unsent text', running: 'running', unjudged: 'run over, not submitted',
  finished: 'submitted, waiting for the judge', broke: 'submitted, broke', held: 'submitted, held',
};

/** How the tab is doing, in the list's own few words. A form is one try, and once it was judged it is finished. A chat that goes on
 *  is not: it was judged as it stood, and its next message and its next judging happen in the same tab, so its row says that it
 *  can go on. */
export function runningWords(state: TabState, look: ChatLook | null = null): string {
  if (chatGoesOn(look)) {
    if (state === 'unjudged') return 'chat answered, not submitted';
    if (state === 'finished' && look?.chat?.submitted) return 'submitted, chat can go on';
    if (state === 'broke') return 'judged: broke, chat can go on';
    if (state === 'held') return 'judged: held, chat can go on';
  }
  return WORDS[state];
}

const COLOURS: Record<TabState, string> = {
  running: 'var(--swan-accent)', filled: 'var(--swan-pending)', changed: 'var(--swan-pending)', unjudged: 'var(--swan-pending)', finished: 'var(--swan-pending)',
  broke: 'var(--swan-broke)', held: 'var(--swan-held)', empty: 'var(--swan-quiet)',
};
/** The colour of those words, by one of the look's own names. */
export function runningColour(state: TabState): string { return COLOURS[state]; }

/** Who opened the tab and who is at work in it, and whether it is the one in front. "" when there is nothing to say. */
export function peopleWords(openedBy: string | null, worker: string | null, isInFront: boolean): string {
  return [openedBy ? `opened by ${openedBy}` : '', worker ? `${worker} is working here` : '', isInFront ? 'in front' : ''].filter(Boolean).join(', ');
}

/** "1 tab", "3 tabs". */
export function tabsCount(count: number): string { return `${count} ${count === 1 ? 'tab' : 'tabs'}`; }

/** What a press of a Close finished button did. `left`: finished tabs among those it was pressed for that are still there. `whose`:
 *  "assistants", "yours" or an assistant's name. */
export function closedWords(closed: number, left: number, whose: string): string {
  const stayed = left === 0 ? '' : ` ${left} finished ${left === 1 ? 'tab stays' : 'tabs stay'}: the one in front, the last one at a challenge, one an assistant is at work in, or one that still holds something.`;
  return closed === 0 ? `Nothing of ${whose} was closed.${stayed}` : `Closed ${closed} finished ${closed === 1 ? 'tab' : 'tabs'} of ${whose}.${stayed}`;
}
