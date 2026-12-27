/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Makes the mixed text: changes each piece, puts the message together again, and remembers what every look made of every
 *          piece, so moving the slider never runs a slow name twice.
 * SRP/DRY check: Pass - MixRunner.swift. Which words change is mixer.ts, running a look is SwanEngine. engine/chain-runner.ts
 *          remembers one text for each step; here one look meets hundreds of pieces, which go to the engine in one call.
 */
import type { Answer, Problem, SwanEngine } from '../contracts';
import type { MixWord } from './message-words';
import { type Looks, type MixRun, lookKey, runsIn } from './mixer';

/** Where something is in a text, in UTF-16. */
export interface MixPlace { start: number; length: number; }
/** A piece that changed: where it was in the message, and where it is in the mixed text. */
export interface MixChange { before: MixPlace; after: MixPlace; isByHand: boolean; }
export interface MixedText {
  output: string;
  changes: MixChange[];
  /** The pieces that could not be changed, and the first reason. */
  failed: number;
  reason: string | null;
}
export interface MixInput { text: string; words: readonly MixWord[]; looks: Looks; joins: boolean; byHand: Looks; }

type Made = { text: string } | { failure: string };
const MOST_KEPT = 4_000;

export class MixRunner {
  private readonly made = new Map<string, Made>();

  constructor(private readonly engine: Pick<SwanEngine, 'runMany'>) {}

  async mixed({ text, words, looks, joins, byHand }: MixInput, signal?: AbortSignal): Promise<Answer<MixedText>> {
    const runs = runsIn(text, words, looks, joins), stopped = await this.make(runs, signal);
    if (stopped) return stopped;
    const mixed: MixedText = { output: '', changes: [], failed: 0, reason: null };
    let read = 0;
    for (const run of runs) {
      const made = this.made.get(keyOf(run))!;
      if ('failure' in made) {
        mixed.failed++;
        mixed.reason ??= made.failure;
      } else if (made.text !== run.text) {
        mixed.output += text.slice(read, run.start);
        const isByHand = Array.from({ length: run.last - run.first + 1 }, (_, index) => run.first + index).some(word => byHand[word] !== undefined);
        mixed.changes.push({ before: { start: run.start, length: run.end - run.start }, after: { start: mixed.output.length, length: made.text.length }, isByHand });
        mixed.output += made.text;
        read = run.end;
      }   // else the look leaves this piece as it is, so it is copied with what follows
    }
    mixed.output += text.slice(read);
    return mixed;
  }

  /** Runs what is not known yet, all in one call. */
  private async make(runs: readonly MixRun[], signal?: AbortSignal): Promise<Problem | null> {
    const missing = () => new Map(runs.map((run): [string, MixRun] => [keyOf(run), run]).filter(([key]) => !this.made.has(key)));
    let wanted = missing();
    if (!wanted.size) return null;
    if (this.made.size + wanted.size > MOST_KEPT) {
      this.made.clear();
      wanted = missing();
    }
    const done = await this.engine.runMany([...wanted.values()].map(run => ({ steps: [...run.look], text: run.text })), signal);
    if ('problem' in done) return done;
    [...wanted.keys()].forEach((key, index) => {
      const { error, output } = done[index];
      this.made.set(key, error ? { failure: plain(error.message) } : { text: output });
    });
    return null;
  }
}

const keyOf = (run: MixRun): string => `${lookKey(run.look)}\n${run.text}`;
/** The engine begins with the number of the step, which this screen does not show. */
const plain = (message: string): string => message.replace(/^step \d+[^:]*: */i, '');
