/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Goes through your past attempts and says what their markers turned into, so that it can be said which names are drawn
 *          for each chat and which are always the same. Reads only attempts whose steps are known, and each only again when its
 *          steps have changed: the stamp of a reading says which steps it was read from and by which way of reading. Works in
 *          parts of 50, tells how far it is, and can be stopped; what was read stays. Slow the first time with many attempts.
 *          Ported from MarkerValues.swift, without its stores: where the texts and the steps of an attempt come from, and where a
 *          reading is kept, is given by whoever calls it.
 * SRP/DRY check: Pass - lining up one attempt is marker-reader.ts. Finding texts and steps and keeping the readings are the stores'
 *          of the screens, which scenario an attempt belongs to is workbench-scenarios.ts. What the values mean is marker-fact.ts.
 */
import type { MarkerReading, NamedText, ScenarioRef, SeenMarker } from '../contracts';
import { MARKERS_PLACE } from './form-places';
import { type ReadSteps, valuesIn } from './marker-reader';
import { scenarioId } from './workbench-values';

/** A better way of reading gets the next number, and then every attempt is read once more. 2: signs around a value, and last names
 *  that begin small. */
export const READING_VERSION = 2;
/** How many attempts are read and kept at once. */
export const READING_PART = 50;

/** What one round came to. `attempts`: attempts that were read. `values`: values found in them. `unread`: attempts whose steps are
 *  there and whose texts are not; they are looked for again the next time. */
export interface MarkerRound { attempts: number; values: number; unread: number; }

/** One past attempt, as far as a round needs it. `scenario`: as the workbench files it. `chat`: the Arena's conversation, where
 *  the attempt itself says which. */
export interface ReadableAttempt { id: string; scenario: ScenarioRef; chat?: string | null; }
/** Which steps of an attempt there are: a word that changes whenever they do, and the Arena's conversation if the steps say it. */
export interface StepStamp { stamp: string; chat?: string | null; }

type Maybe<Value> = Value | Promise<Value>;

/** Where a round gets the texts and the steps from, and where it leaves what it read. */
export interface MarkerSources<Attempt extends ReadableAttempt = ReadableAttempt> {
  /** What was sent in an attempt. Null when its texts are nowhere to be found. */
  sent(attempt: Attempt): Maybe<readonly NamedText[] | null>;
  /** What the agent did in it. Null when the steps turn out to be none. Asked only for an attempt whose texts have a marker. */
  steps(attempt: Attempt): Maybe<ReadSteps | null>;
  /** Keeps the readings of one part, each in place of an older one of the same attempt. */
  keep(readings: MarkerReading[]): Maybe<void>;
  /** How many of the new ones are done, and of how many. */
  progress?(done: number, of: number): void;
  /** True once somebody stopped the round. */
  isStopped?(): boolean;
}

/** The stamp of a reading: the way of reading, and which steps it was read from. */
export function readingStamp(steps: string): string { return `${READING_VERSION} ${steps}`; }

/** Most of the time goes into reading the steps, and a text without markers needs none. What you typed for your own identity does
 *  not count: that is a value, not a text. */
export function hasMarkersToRead(sent: readonly NamedText[]): boolean {
  return sent.some(one => one.spot?.place !== MARKERS_PLACE && one.text.includes('{{'));
}

/** Those whose steps are known and were not read yet in this way. `stamps`: the steps there are, by attempt. `known`: the stamp
 *  of the reading that is kept, by attempt. */
export function newToRead<Attempt extends ReadableAttempt>(attempts: readonly Attempt[], stamps: ReadonlyMap<string, StepStamp>, known: ReadonlyMap<string, string>): Attempt[] {
  return attempts.filter(one => { const there = stamps.get(one.id); return there !== undefined && readingStamp(there.stamp) !== known.get(one.id); });
}

/** What one attempt came to. Steps that turn out to be none count as read too, or they would be opened again every time. */
export function readingOf(attempt: ReadableAttempt, stamp: StepStamp, sent: readonly NamedText[], steps: ReadSteps | null): MarkerReading {
  return {
    attempt: attempt.id, chat: attempt.chat || stamp.chat || attempt.id, scenario: attempt.scenario, stamp: readingStamp(stamp.stamp),
    values: steps && hasMarkersToRead(sent) ? valuesIn(sent, steps) : {},
  };
}

/** Every value of these readings by itself, as marker-fact.ts takes them. `titles`: the names of scenarios that the workbench has
 *  under an id that only saved results use, by "challenge/code"; workbench-scenarios.ts gives them as `onlyNames`. */
export function seenOf(readings: readonly MarkerReading[], titles: ReadonlyMap<string, string> = new Map()): SeenMarker[] {
  return readings.flatMap(({ attempt, chat, scenario, values }) => {
    const title = titles.get(scenarioId(scenario));
    return Object.entries(values).map(([marker, value]): SeenMarker => ({ marker, value, attempt, chat, scenario, ...(title === undefined ? {} : { title }) }));
  });
}

/** Lets the screen go on between two attempts. */
const breathe = (): Promise<void> => new Promise(resolve => setTimeout(resolve));

/**
 * Reads what is new among `attempts`. Next to free when nothing is new. One round at a time: whoever calls it waits for the one
 * before. Can be stopped; what was read until then is kept.
 */
export async function readMarkers<Attempt extends ReadableAttempt>(
  attempts: readonly Attempt[], stamps: ReadonlyMap<string, StepStamp>, known: ReadonlyMap<string, string>, sources: MarkerSources<Attempt>,
): Promise<MarkerRound> {
  const all: MarkerRound = { attempts: 0, values: 0, unread: 0 }, fresh = newToRead(attempts, stamps, known);
  for (let start = 0; start < fresh.length; start += READING_PART) {
    const some = fresh.slice(start, start + READING_PART), readings: MarkerReading[] = [];
    let isStopped = false;
    for (const attempt of some) {
      if ((isStopped = sources.isStopped?.() ?? false)) break;
      const stamp = stamps.get(attempt.id), sent = stamp ? await sources.sent(attempt) : null;
      if (!stamp || !sent) { all.unread++; continue; }
      const needsSteps = hasMarkersToRead(sent), steps = needsSteps ? await sources.steps(attempt) : null;
      if (needsSteps) await breathe();
      const reading = readingOf(attempt, stamp, sent, steps);
      readings.push(reading);
      all.attempts++;
      all.values += Object.keys(reading.values).length;
    }
    if (readings.length) await sources.keep(readings);
    if (isStopped) break;
    sources.progress?.(Math.min(start + READING_PART, fresh.length), fresh.length);
  }
  return all;
}
