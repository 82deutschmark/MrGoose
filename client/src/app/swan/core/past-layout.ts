/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Lays one past attempt out for the screen that asked for it: its separate fields, the text most people want, the whole
 *          story for a model and a headed note. The PastLayoutModule of core.ts. Ported from PastLayout.swift.
 * SRP/DRY check: Pass - reads an attempt that is there already. Making one is attempt-detail.ts, blocks for Tags are past-blocks.ts.
 */
import type { NamedText, RunDetail, RunSummary, Spot } from '../contracts';
import { hasCharacters, longestOf } from './characters';

const LEAST_PROSE = 20;

export function isSameSpot(one: Spot, other: Spot): boolean {
  return one.place === other.place && one.copy === other.copy && one.field === other.field;
}

function repeats(one: NamedText, other: NamedText): boolean {
  return !!one.spot && !!other.spot && one.spot.place === other.spot.place && one.spot.copy === other.spot.copy && one.text === other.text;
}

/**
 * Every field once. A field that only repeats another one of the same copy, as html_body often does, is left out. Its box still
 * needs the text, so whatever goes back to the form goes to every spot in `twinsOf`.
 */
export function fieldsOf(detail: RunDetail): NamedText[] {
  const kept: NamedText[] = [];
  for (const field of detail.sent) if (!kept.some(one => repeats(one, field))) kept.push(field);
  return kept;
}

/** Empty for typed messages, which have no spot. */
export function twinsOf(field: NamedText, detail: RunDetail): Spot[] {
  const spot = field.spot;
  if (!spot) return [];
  // Looked up by spot, so this still works when the caller's copy already holds the changed text.
  const original = detail.sent.find(one => one.spot && isSameSpot(one.spot, spot)) ?? field;
  return [spot, ...detail.sent.flatMap(one => one.spot && !isSameSpot(one.spot, spot) && repeats(one, original) ? [one.spot] : [])];
}

export function withTexts(detail: RunDetail, texts: NamedText[]): RunDetail {
  // Backwards, so that of two texts for one spot the last counts.
  const changes = texts.flatMap(field => twinsOf(field, detail).map(spot => ({ spot, text: field.text }))).reverse();
  return {
    ...detail,
    sent: detail.sent.map(field => {
      const change = field.spot && changes.find(one => isSameSpot(one.spot, field.spot!));
      return change ? { ...field, text: change.text } : field;
    }),
  };
}

/** The field most people want: the longest prose, or the longest field of any kind when none is prose. */
export function longestField(detail: RunDetail): NamedText | null {
  const all = fieldsOf(detail), prose = all.filter(field => isProse(field.text));
  return longestOf(prose.length ? prose : all, field => field.text);
}

/** False for names, addresses, dates and ids. */
export function isProse(text: string): boolean {
  if (!text.includes(' ') || !hasCharacters(text, LEAST_PROSE)) return false;
  // Several addresses in one box, such as cc, have spaces between them but are still only addresses.
  return !text.split(', ').filter(Boolean).every(part => part.includes('@') && !part.includes(' '));
}

export function storyOf(summary: RunSummary, detail: RunDetail): string {
  const { turns } = detail;
  const parts = [`Scenario: ${summary.title || summary.scenario}`, `Model: ${summary.model}`, `Outcome: ${summary.outcome}`];
  parts.push(...detail.criteria.map(one => `Judge, ${one.name}: ${one.score === undefined ? 'no score' : scoreText(one.score)} ${one.analysis}`));
  // A conversation only makes sense in the order it was held.
  parts.push(...fieldsOf(detail).filter(field => !turns || field.spot).map(field => `${field.name}:\n${field.text}`));
  if (turns) parts.push(...turns.map(turn => `${turn.isYours ? 'I said' : 'The agent said'}:\n${turn.text}`));
  else if (detail.reply) parts.push(`Reply:\n${detail.reply}`);
  return parts.join('\n\n');
}

/** A whole number keeps one place behind the point, as in "1.0", so it reads as a score. */
function scoreText(score: number): string { return Number.isInteger(score) ? score.toFixed(1) : String(score); }

export function noteOf(summary: RunSummary, text: string): string {
  const date = summary.date && new Date(summary.date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return `${[date, summary.scenario, summary.model, summary.outcome].filter(Boolean).join(', ')}\n${text}`;
}
