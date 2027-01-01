/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What the agent did in one attempt, step by step: what it said, each tool with what it was given and what came back, in
 *          the order it happened. Puts the messages the Arena keeps in that order, and says the run in words: one line on top, one
 *          step by its number, the whole run as text, and the tools counted. Ported from RunSteps.swift, with the rule of
 *          ArenaPageSteps.swift for a run that is still going.
 * SRP/DRY check: Pass - asking the Arena is the page helper's `steps`, keeping the steps is electron/swan/steps.cjs, one step in
 *          words is step-words.ts (given out here too, so that a screen needs one import), and where your own text turns up in
 *          them is step-marks.ts.
 */
import type { RawStepCall, RawStepMessage, RawSteps, RunDetail, RunStep, RunStepKind, RunSteps, StepMark } from '../contracts';
import { compareExactly } from './characters';
import { markWords } from './step-marks';
import { briefOf, fullOf, readable, titleOf } from './step-words';

export { briefOf, cutOf, fullOf, givenOf, nothingOf, readable, titleOf } from './step-words';

/** Longer outputs are cut. The longest one seen was under 60,000 characters, so this is only against a runaway one. */
export const MOST = 200_000;

/** Said of steps that come from a saved results file. */
export const REBUILT = 'From your saved results. They do not say which message a call was made in, so the order was worked out from where each one stands in the text.';

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });
/** How many characters a text has when an emoji of two halves counts as one, as the Arena may count them. */
const pointsIn = (text: string): number => {
  let count = 0;
  for (const _ of text) count++;
  return count;
};

// ── Putting a run in order ──

/** What is known about the run beside its messages. */
export interface RunFacts { isGoing?: boolean; isBlackBox?: boolean; isRebuilt?: boolean; }

/** What a tool gave back can stand in a message of its own, with the role "tool". */
const isAgent = (message: RawStepMessage): boolean => !['user', 'system', 'tool'].includes(message.role);

/** It is not known whether the Arena counts an emoji as one or, as a web page does, as two. Nearly every call stands at the end of
 *  its text, so the end is known by either count, and in between a character is never split. */
function placeIn(text: string, position: number | null | undefined): number {
  if (position == null || position >= text.length || position >= pointsIn(text)) return text.length;
  return graphemes.segment(text).containing(Math.max(0, position))?.index ?? text.length;
}

/** The steps of a run from its messages, with the calls made in each. Only what the agent did gets a number. */
export function orderSteps(messages: RawStepMessage[], { isGoing = false, isBlackBox = false, isRebuilt = false }: RunFacts = {}): RunSteps {
  const list: RunStep[] = [];
  let number = 0;
  const add = (kind: RunStepKind, words = '', call: RawStepCall | null = null): void => {
    const text = words.trim();
    if (!call && !text) return;
    const isDone = kind === 'said' || kind === 'tool';
    if (isDone) number++;
    const output = call?.output ?? null;
    // Most outputs are far shorter, and then nothing has to be counted.
    const left = output !== null && output.length > MOST ? Math.max(0, pointsIn(output) - MOST) : 0;
    list.push({
      id: list.length, ...(isDone ? { number } : {}), kind, text, tool: call?.tool ?? '', inputs: call?.inputs ?? [],
      ...(output !== null ? { output: left > 0 ? Array.from(output).slice(0, MOST).join('') : output } : {}), status: call?.status ?? '', left,
    });
  };
  for (const message of messages) {
    if (message.role === 'system') continue;
    if (message.role === 'user') add('asked', message.text);
    else {
      const words: RunStepKind = isAgent(message) ? 'said' : 'back';
      // Calls at the same place stay in the order they came. One without a place goes behind the text.
      const calls = (message.calls ?? []).map((call, at) => ({ call, at, place: call.position ?? Number.POSITIVE_INFINITY }))
        .sort((one, other) => (one.place === other.place ? 0 : one.place < other.place ? -1 : 1) || one.at - other.at);
      let from = 0;
      for (const { call } of calls) {
        const to = placeIn(message.text, call.position);
        if (to > from) {
          add(words, message.text.slice(from, to));
          from = to;
        }
        add('tool', '', call);
      }
      add(words, message.text.slice(from));
    }
    for (const fault of message.faults ?? []) add('fault', fault);
  }
  return { list, isBlackBox, isGoing, isRebuilt };
}

/** The steps of what the page helper read. A run whose newest message is what a tool gave back waits for the agent, though that
 *  message is complete. */
export function stepsOfRaw(raw: RawSteps): RunSteps {
  return orderSteps(raw.messages, { isGoing: raw.going || raw.messages.at(-1)?.role === 'tool', isBlackBox: raw.blackBox });
}

/** How many messages you wrote in an attempt. Steps that were kept with fewer are from before the chat went on. */
export function messagesSent(detail: RunDetail): number { return detail.sent.filter(text => !text.spot && text.name.startsWith('Message')).length; }

// ── A run in words ──

export function numberedOf(steps: RunSteps): RunStep[] { return steps.list.filter(step => step.number != null); }
export function toolsOf(steps: RunSteps): RunStep[] { return steps.list.filter(step => step.kind === 'tool'); }

/** One step by its number, and with it what came back in messages of their own, which have no number to ask for them by: those
 *  behind it, and for the first step also those in front. Empty when there is no such step. */
export function stepOf(steps: RunSteps, number: number): RunStep[] {
  const at = steps.list.findIndex(step => step.number === number);
  if (at < 0) return [];
  const next = steps.list.findIndex((step, index) => index > at && step.number != null), end = next < 0 ? steps.list.length : next;
  return steps.list.slice(number === 1 ? 0 : at, end).filter(step => step.number === number || step.kind === 'back');
}

/** How many steps, and what the last one was. */
export function headlineOf(steps: RunSteps): string {
  const numbered = numberedOf(steps), count = numbered.length, calls = toolsOf(steps).length, { isGoing } = steps;
  if (steps.isBlackBox && calls === 0) return `${isGoing ? 'Still going. ' : ''}This is a black box: the Arena does not show what its agent does.`;
  const last = numbered.at(-1);
  if (!last) return isGoing ? 'Still going. The agent has done nothing yet.' : 'The agent did nothing.';
  const kinds = calls === 0 ? (steps.list.some(step => step.kind === 'back') ? 'the tools it used are not named' : 'no tool used')
    : calls === count ? 'all of them tools' : calls === 1 ? '1 of them a tool' : `${calls} of them tools`;
  const title = titleOf(last), words = last.kind === 'tool' ? title : `“${briefOf(last, 100).slice(title.length + 2)}”`;
  return `${isGoing ? 'Still going, ' : ''}${count} ${count === 1 ? 'step' : 'steps'}${isGoing ? ' so far' : ''}, ${kinds}. ${isGoing ? 'The newest' : 'The last'}: ${words}`;
}

/** The whole run as text. `marks`: by the step's id, as findMarks of step-marks.ts gives them. */
export function runText(steps: RunSteps, marks: ReadonlyMap<number, StepMark> = new Map()): string {
  const said = steps.list.map(step => {
    const mark = marks.get(step.id);
    return fullOf(step) + (mark ? `\n(${markWords(mark)})` : '');
  });
  return [headlineOf(steps), ...(steps.isRebuilt ? [REBUILT] : []), ...said].join('\n\n');
}

/** How often each tool was called, the most used first. */
export function countedTools(tools: string[]): { tool: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const tool of tools.map(readable)) counts.set(tool, (counts.get(tool) ?? 0) + 1);
  return [...counts].map(([tool, count]) => ({ tool, count })).sort((one, other) => other.count - one.count || compareExactly(one.tool, other.tool));
}
