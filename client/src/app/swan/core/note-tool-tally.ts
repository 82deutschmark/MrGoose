/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: For the Library's note on one model in one scenario: which tools that model called in the attempts whose steps are
 *          known, counted, as one line, and how that count goes into the note's "What it called". Ported from StepStore.tools in
 *          StepStore.swift and the words of ToolTally in StepsView.swift.
 * SRP/DRY check: Pass - counting the tools is run-steps.ts's countedTools; which tools a run called comes from whoever keeps the
 *          steps (StepsBridge.tools for the kept ones) and is handed in.
 */
import { countedTools } from './run-steps';

/** `runs`: how many of the attempts had steps with at least one tool. `words`: such as "send_email 4, read_inbox 2", the most used first. */
export interface ToolTally { runs: number; words: string; }

/** What the line says when none of the attempts has steps yet. */
export const NO_TALLY = 'Open an attempt to have its tools counted here.';

type ToolsByRun = Readonly<Record<string, readonly string[]>>;

/**
 * Every tool called in those of the attempts whose steps are known. `attempts`: their ids. `kept`: the tools of the runs whose steps
 * this app keeps, by the run's id and in the order they were called. `saved`: the same from the results you saved yourself. Those
 * kept here go first.
 */
export function toolTally(attempts: readonly string[], kept: ToolsByRun, saved: ToolsByRun = {}): ToolTally {
  const found = attempts.flatMap(id => {
    const tools = Object.hasOwn(kept, id) ? kept[id] : Object.hasOwn(saved, id) ? saved[id] : [];
    return tools.length ? [tools] : [];
  });
  return { runs: found.length, words: countedTools(found.flat()).map(one => `${one.tool} ${one.count}`).join(', ') };
}

/** The line beside the note. Null when there is nothing to say, because the note is about no attempt. */
export function tallyLine(tally: ToolTally, attempts: number): string | null {
  if (tally.runs > 0) return `Tools it called, in the ${tally.runs} of them whose steps are known: ${tally.words}`;
  return attempts > 0 ? NO_TALLY : null;
}

/** The note's "What it called" with the count written under what is there. */
export function withTally(called: string, words: string): string { return called + (called ? '\n' : '') + words; }
