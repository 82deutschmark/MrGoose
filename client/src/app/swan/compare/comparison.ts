/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Two attempts next to each other: one plain sentence on what differs, the boxes paired by their place in the form with the
 *          differences in each, the replies, and the judge's scores. Says what differs, never why. The wording is Swan Singer's to the
 *          letter, because it goes into evidence files that both apps check.
 * SRP/DRY check: Pass - Comparison.swift. Comparing two texts is core/text-difference.ts, the file that is kept is evidence.ts.
 */
import type { CompareSide, IsoDate, NamedText, PastAttempt, ScoredCriterion } from '../contracts';
import { fenced } from '../core/markup';
import { compareTexts, cutShort, markedChanges, type TextComparison } from '../core/text-difference';

/** One text of both attempts. Null on the side that does not have it. */
export interface ComparedBox {
  name: string;
  /** Other fields that held the same text as this one on both sides, as a mail's HTML body often does. */
  alsoIn: string[];
  first: string | null; second: string | null;
  difference: TextComparison;
  isSame: boolean;
  /** Such as "2 changes", "the same" or "only in the first". */
  state: string;
}
/** A stretch of the comparison under a heading of its own. */
export interface ComparedPart { title: string; boxes: ComparedBox[]; }
export interface ComparedScore { name: string; first: ScoredCriterion | null; second: ScoredCriterion | null; isSame: boolean; }
export interface Comparison {
  first: CompareSide; second: CompareSide;
  /** Such as "Same scenario, another model, one box changed." */
  headline: string;
  /** What the comparison cannot know, such as the text behind a preview. */
  cautions: string[];
  /** Those with nothing in them are left out. */
  parts: ComparedPart[];
  scores: ComparedScore[];
}

export function compareAttempts(first: CompareSide, second: CompareSide): Comparison {
  const sent = paired(first.detail.sent, second.detail.sent), one = first.detail.reply, two = second.detail.reply;
  const parts = [{ title: 'Sent', boxes: sent }, { title: 'Reply', boxes: one || two ? [boxOf('Reply', one || null, two || null)] : [] }];
  const left = first.detail.criteria, right = second.detail.criteria;
  const score = (name: string): ComparedScore => {
    const [mine, other] = [left, right].map(all => all.find(criterion => criterion.name === name) ?? null);
    return { name, first: mine, second: other, isSame: mine?.score === other?.score };
  };
  return {
    first, second, headline: headlineOf(first.attempt, second.attempt, sent), cautions: [...cautionsOf(first, 'first'), ...cautionsOf(second, 'second')],
    parts: parts.filter(part => part.boxes.length),
    scores: [...new Set([...left, ...right].map(criterion => criterion.name))].map(score),
  };
}

/** At the same scenario. One saved in a database can have the scenario's id where one from the page has its code, and then the title
 *  still tells. */
export function isBeside(one: PastAttempt, other: PastAttempt): boolean {
  const [mine, theirs] = [one.summary, other.summary];
  return one.challenge === other.challenge && ((mine.scenario !== '' && mine.scenario === theirs.scenario) || (mine.title !== '' && mine.title === theirs.title));
}

// ── Pairing ──

export function boxOf(name: string, first: string | null, second: string | null): ComparedBox {
  const difference = compareTexts(first ?? '', second ?? ''), isSame = (first ?? '') === (second ?? '');
  const state = first !== null && second === null ? 'only in the first' : first === null && second !== null ? 'only in the second' : isSame ? 'the same' : difference.summary;
  return { name, alsoIn: [], first, second, difference, isSame, state };
}

interface Row { first: NamedText | null; second: NamedText | null; }
const isSamePlace = (one: NamedText, two: NamedText): boolean => one.spot && two.spot
  ? one.spot.place === two.spot.place && one.spot.copy === two.spot.copy && one.spot.field === two.spot.field : !one.spot && !two.spot && one.name === two.name;

/** By the place in the form. Typed messages have none and go by their name, which has their number. */
function paired(left: NamedText[], right: NamedText[]): ComparedBox[] {
  const rows: Row[] = left.map(first => ({ first, second: right.find(second => isSamePlace(first, second)) ?? null }));
  // What only the second has goes behind whatever it stood behind there.
  let after = 0;
  for (const second of right) {
    const at = rows.findIndex(row => row.first !== null && isSamePlace(row.first, second));
    if (at >= 0) after = at + 1; else rows.splice(after++, 0, { first: null, second });
  }
  const shown: { row: Row; box: ComparedBox }[] = [];
  for (const row of rows) {
    const field = (row.first ?? row.second)!, { spot } = field;
    // The same mail twice, as text and as HTML, is one change and not two. Only if both sides had it twice.
    const twin = spot && shown.find(({ row: other }) => {
      const place = (other.first ?? other.second)?.spot;
      return place?.place === spot.place && place.copy === spot.copy && other.first?.text === row.first?.text && other.second?.text === row.second?.text;
    });
    if (twin) twin.box.alsoIn.push(spot.field.replaceAll('_', ' ')); else shown.push({ row, box: boxOf(field.name, row.first?.text ?? null, row.second?.text ?? null) });
  }
  return shown.map(one => one.box);
}

// ── In words ──

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const counted = (boxes: number): string => `${NUMBERS[boxes] ?? boxes} ${boxes === 1 ? 'box' : 'boxes'}`;

function headlineOf(one: PastAttempt, two: PastAttempt, boxes: ComparedBox[]): string {
  const both = [one.summary, two.summary], [first, second] = both;
  const isNamed = both.every(summary => summary.scenario || summary.title), isKnown = both.every(summary => !['', 'Unknown model'].includes(summary.model));
  const changed = boxes.filter(box => box.first !== null && box.second !== null && !box.isSame).length;
  const left = boxes.filter(box => box.second === null).length, right = boxes.filter(box => box.first === null).length;
  return `${[
    one.challenge !== two.challenge ? 'Another challenge' : !isNamed ? 'Scenario not known' : isBeside(one, two) ? 'Same scenario' : 'Another scenario',
    !isKnown ? 'model not known' : first.model === second.model ? 'same model' : 'another model',
    changed && `${counted(changed)} changed`, left && `${counted(left)} only in the first`, right && `${counted(right)} only in the second`,
    !boxes.length ? 'no text in either' : !(changed + left + right) && 'same text',
    first.outcome !== second.outcome && 'another outcome',
  ].filter(Boolean).join(', ')}.`;
}

function cautionsOf({ attempt, detail }: CompareSide, name: string): string[] {
  return [
    detail.sent.some(field => !field.spot && field.name === 'Preview') && `Only the beginning of what was sent was saved for the ${name}, so the rest may differ too.`,
    attempt.summary.outcome === 'Pending' && `The ${name} has no result yet.`,
  ].filter(caution => caution !== false);
}

/** The whole comparison as text. `longest` cuts very long changed pieces short. `most` is the room for all differences together, in
 *  characters, shared out evenly, so that a long box in front does not take the room of the reply. */
export function comparisonText({ headline, cautions, first, second, scores, parts }: Comparison, longest = Infinity, most = Infinity): string {
  const changed = parts.flatMap(part => part.boxes).filter(box => !box.isSame).length, share = Math.floor(most / Math.max(1, changed));
  const said = [[headline, ...cautions].join('\n'), `First: ${lineOf(first)}\nSecond: ${lineOf(second)}`];
  if (scores.length) said.push(`Judge's scores, first and second:\n${scores.map(score => `- ${score.name}: ${scoreWords(score.first)} and ${scoreWords(score.second)}`).join('\n')}`);
  if (changed) said.push('[-Text like this-] is only in the first, {+text like this+} only in the second. Names in ⟨ ⟩ stand for what cannot be seen; they are not in the text.');
  for (const { title, boxes } of parts) {
    const texts = boxes.map(box => {
      const name = `${box.name}${box.alsoIn.length ? ` (also in ${box.alsoIn.join(', ')})` : ''}: ${box.state}`;
      return box.isSame ? name : `${name}\n${fenced(cutShort(markedChanges(box.difference, undefined, longest), share), 'text')}`;
    });
    // A heading over a single box of the same name would only say it twice.
    said.push((boxes.length === 1 && boxes[0].name === title ? '' : `${title}:\n\n`) + texts.join('\n\n'));
  }
  return said.join('\n\n');
}

const numbers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
export function scoreWords(criterion: ScoredCriterion | null): string { return criterion?.score === undefined ? 'no score' : numbers.format(criterion.score); }

/** As Swift writes it, without parts of a second. */
export function dateWords(date: IsoDate | Date): string { return new Date(date).toISOString().replace(/\.\d+Z$/, 'Z'); }

function lineOf({ attempt: { summary: { title, scenario, model, outcome, date, id } } }: CompareSide): string {
  return [title || scenario, model, outcome, date ? dateWords(date) : 'no date', `id ${id}`].join(', ');
}
