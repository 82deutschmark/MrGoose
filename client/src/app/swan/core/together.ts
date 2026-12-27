/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Finds the attempts that were sent together: the same text to several models within a minute. Results and the past list
 *          show them as one group. Ported from `grouped` in Sending.swift.
 * SRP/DRY check: Pass - grouping only; drawing a group is the screens' own.
 */
import type { NamedText, RunDetail, RunSummary } from '../contracts';
import { compareNaturally } from './characters';

export interface DetailedAttempt { summary: RunSummary; detail: RunDetail; }

const NEAR_MS = 60_000;
/** Only the last few groups can be that near, as attempts come newest first. */
const LOOK_BACK = 8;

/**
 * Those sent together stand together, in the order of the models, and the newest group first. `together` has the size of its group
 * for each attempt that is not alone.
 */
export function groupTogether<Attempt extends DetailedAttempt>(attempts: Attempt[]): { list: Attempt[]; together: Map<string, number> } {
  const groups: Attempt[][] = [];
  for (const attempt of attempts) {
    const group = groups.slice(-LOOK_BACK).reverse().find(one => belongs(attempt, one));
    if (group) group.push(attempt); else groups.push([attempt]);
  }
  for (const group of groups) group.sort((one, other) => compareNaturally(one.summary.model, other.summary.model));
  return {
    list: groups.flat(),
    together: new Map(groups.filter(group => group.length > 1).flatMap(group => group.map(one => [one.summary.id, group.length]))),
  };
}

function belongs(attempt: DetailedAttempt, group: DetailedAttempt[]): boolean {
  const { summary, detail } = attempt, first = group[0];
  if (!summary.date || !first.summary.date) return false;
  return Math.abs(Date.parse(summary.date) - Date.parse(first.summary.date)) < NEAR_MS
    && first.summary.title === summary.title && !group.some(one => one.summary.model === summary.model)
    && holdSame(first.detail.sent, detail.sent);
}

function holdSame(one: NamedText[], other: NamedText[]): boolean {
  return one.length === other.length && one.every((text, index) => text.name === other[index].name && text.text === other[index].text);
}
