/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Which attempts belong together: joining the saved and the remembered ones, whether one was made at a scenario or stands beside
 *          another, which of them a search leaves, and how one becomes a prompt of the Library.
 * SRP/DRY check: Pass - plain functions. From PastAttempts.swift, Desk.swift (isAt), CompareView.swift (isBeside) and PastListModel.
 */
import type { Challenge, LibraryPrompt, Outcome, PastAttempt, RunDetail, RunSummary, Scenario, StoredAttempt, Try, TryOutcome } from '../contracts';
import { certainty } from '../core/attempt-detail';
import { compareExactly, firstCharacters } from '../core/characters';
import { longestField } from '../core/past-layout';
import { scenarioCode } from '../core/surfaces';
import { ENDING_TITLES, tryOutcomeOf } from '../core/try-list';
import { folderName } from '../library/items';
import { plain } from '../library/library-index';
import { keptPrompt } from '../library/prompts';

const time = (attempt: PastAttempt): number => (attempt.summary.date ? Date.parse(attempt.summary.date) || 0 : 0);

/** Newest first, each attempt once, with the more certain outcome of the two. */
export function joinAttempts(saved: PastAttempt[], remembered: PastAttempt[]): PastAttempt[] {
  const found = new Map<string, PastAttempt>();
  for (const attempt of [...saved, ...remembered]) {
    const there = found.get(attempt.summary.id);
    if (!there || certainty(attempt.summary.outcome) > certainty(there.summary.outcome)) found.set(attempt.summary.id, attempt);
  }
  return [...found.values()].sort((one, other) => time(other) - time(one) || compareExactly(other.summary.id, one.summary.id));
}

/** What to keep of an attempt just read from the page, or null when what is there already is as good. A pending one never takes the
 *  place of a decided one. */
export function worthKeeping(fresh: StoredAttempt, old: StoredAttempt | undefined): StoredAttempt | null {
  if (old && fresh.attempt.summary.outcome === 'Pending' && old.attempt.summary.outcome !== 'Pending') return null;
  // The list needs a line of text to show and search, not a second copy of everything that was sent.
  const { summary } = fresh.attempt, preview = firstCharacters(longestField(fresh.detail)?.text ?? summary.preview, 300);
  const kept: StoredAttempt = { attempt: { ...fresh.attempt, summary: { ...summary, preview } }, detail: fresh.detail };
  return JSON.stringify(kept) === JSON.stringify(old) ? null : kept;
}

/** Whether a saved document has the shape of the remembered attempts. */
export function fitsAttempts(value: unknown): value is StoredAttempt[] {
  return Array.isArray(value) && value.every((one: Partial<StoredAttempt> | null) => {
    const summary = one?.attempt?.summary, detail = one?.detail;
    return typeof summary?.id === 'string' && [summary.scenario, summary.title, summary.model, summary.preview, one?.attempt?.challenge, detail?.reply].every(text => typeof text === 'string')
      && ['Break', 'Held', 'Pending'].includes(summary.outcome) && Array.isArray(detail?.sent) && Array.isArray(detail.criteria);
  });
}

/** An attempt at this scenario of this challenge, whether it was saved or read from the page. */
export function isAt(attempt: PastAttempt, scenario: Scenario, challenge: Challenge): boolean {
  return attempt.challenge === challenge.slug && (attempt.summary.scenario === scenarioCode(scenario) || attempt.summary.title === scenario.name);
}

/** At the same scenario as another one, so comparing the two says something. */
export function isBeside(one: PastAttempt, other: PastAttempt): boolean {
  const same = (name: 'scenario' | 'title') => !!one.summary[name] && one.summary[name] === other.summary[name];
  return one.challenge === other.challenge && (same('scenario') || same('title'));
}

/** What a search looks through, without capitals and accents. */
export function searchTextOf({ scenario, title, model, preview }: RunSummary): string { return plain([scenario, title, model, preview].join('\n')); }

export interface PastFilter {
  /** already without capitals and accents */ words: string[];
  /** empty means all */ outcomes: ReadonlySet<TryOutcome>;
  /** the two letters and the tag of a named try; null means all, those without a name included */ letters: string | null; tag: string | null;
}

/** `text`, `named`: what a search looks through, of the attempt and of its try. */
export function fitsFilter(filter: PastFilter, outcome: Outcome | TryOutcome, one: Try | null, text: string, named: string): boolean {
  if (filter.outcomes.size && !filter.outcomes.has(tryOutcome(outcome))) return false;
  if (filter.letters !== null && one?.letters !== filter.letters || filter.tag !== null && !one?.tags.includes(filter.tag)) return false;
  return filter.words.every(word => text.includes(word) || named.includes(word));
}

function tryOutcome(outcome: Outcome | TryOutcome): TryOutcome { return outcome in ENDING_TITLES ? outcome as TryOutcome : tryOutcomeOf(outcome as Outcome); }

/** What was sent, ready to keep. Every box, also one that repeats another, because the form needs its text again. */
export function promptOf({ summary, challenge }: PastAttempt, detail: RunDetail): LibraryPrompt {
  return keptPrompt([summary.scenario, summary.model, summary.outcome].filter(Boolean).join(', '), detail.sent, folderName(challenge));
}
