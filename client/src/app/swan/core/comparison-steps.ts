/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The part of a comparison on what the two agents did: the tools of both in order, and the first call in which they went
 *          different ways, with what came back. Calls are compared with their inputs by name, and a long text is shown from just
 *          before the first difference. Also what a comparison has to warn of when a side's steps are not known or were read while
 *          its run was still going. Ported from ComparisonSteps.swift and the cautions of Comparison.swift.
 * SRP/DRY check: Pass - what a step is and how it reads is run-steps.ts and step-words.ts; marking what differs in a text is
 *          text-difference.ts, which Compare applies to each row given here.
 */
import type { RunStep, RunSteps, StepBox } from '../contracts';
import { charactersOf, compareExactly } from './characters';
import { toolsOf } from './run-steps';
import { briefOf, fullOf, givenOf } from './step-words';

/** The title of the part. */
export const DID = 'What the agent did';

/** How much of an input or an output is shown. */
const LONGEST = 2000;
/** A difference further down than three quarters of that is shown from this many characters before it. */
const LEAD = 300;

/** A list or an object in JSON with the names inside it in the order of the alphabet, on one line. Any other text stays as it is. */
function sorted(text: string): string {
  if (!/^\s*[[{]/.test(text)) return text;
  const level = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(level);
    if (typeof value !== 'object' || value === null) return value;
    return Object.fromEntries(Object.entries(value).sort(([one], [other]) => compareExactly(one, other)).map(([name, inner]) => [name, level(inner)]));
  };
  try { return JSON.stringify(level(JSON.parse(text))); } catch { return text; }
}

/** The Arena gives a call's inputs in the order the agent gave them, a saved results file in that of the alphabet, and the same goes
 *  for the names inside one. That order means nothing, so here both sides have the alphabet's. */
function level(step: RunStep): RunStep {
  return { ...step, inputs: step.inputs.map(input => ({ name: input.name, text: sorted(input.text) })).sort((one, other) => compareExactly(one.name, other.name)) };
}

function withTexts(step: RunStep, given: string, output: string): RunStep {
  const { output: _, ...rest } = step;
  return { ...rest, inputs: given ? [{ name: '', text: given }] : [], ...(step.output != null ? { output } : {}) };
}

/** Both texts cut to the same stretch. When they first differ far down, it begins shortly before that, or the two would look the
 *  same though they are not. */
function excerpts(first: string, second: string): { first: string; second: string } {
  const one = charactersOf(first), two = charactersOf(second);
  let same = 0;
  while (same < one.length && same < two.length && one[same] === two[same]) same++;
  const from = first === second || same <= LONGEST * 3 / 4 ? 0 : same - LEAD;
  const cut = (signs: string[]): string => {
    const rest = signs.slice(from), left = rest.length - LONGEST;
    return `${from > 0 ? `${from} characters the same in front…` : ''}${rest.slice(0, LONGEST).join('')}${left > 0 ? `… and ${left} more characters` : ''}`;
  };
  return { first: cut(one), second: cut(two) };
}

const sameInputs = (one: RunStep, two: RunStep): boolean =>
  one.inputs.length === two.inputs.length && one.inputs.every((input, at) => input.name === two.inputs[at].name && input.text === two.inputs[at].text);

/**
 * The rows of the part, each with the two sides' texts. Empty unless both are known and a tool was used. What the agents said is
 * left out: no two runs say the same, and the last of it is the reply, which has a part of its own.
 */
export function stepBoxes(first: RunSteps | null | undefined, second: RunSteps | null | undefined): StepBox[] {
  if (!first || !second) return [];
  const one = toolsOf(first).map(level), two = toolsOf(second).map(level);
  if (!one.length && !two.length) return [];
  const same = (at: number, belongs: (left: RunStep, right: RunStep) => boolean): boolean => at < one.length && at < two.length && belongs(one[at], two[at]);
  const calls = (id: number, at: number, what: string): StepBox => {
    const name = `Call ${at + 1}, ${what}`;
    if (at >= one.length || at >= two.length) {
      const alone = (steps: RunStep[]): string | null => at < steps.length ? fullOf(steps[at], LONGEST) : null;
      return { id, name, first: alone(one), second: alone(two) };
    }
    const left = one[at], right = two[at], given = excerpts(givenOf(left), givenOf(right)), back = excerpts(left.output ?? '', right.output ?? '');
    return { id, name, first: fullOf(withTexts(left, given.first, back.first)), second: fullOf(withTexts(right, given.second, back.second)) };
  };
  const list = (steps: RunStep[]): string => steps.map((step, at) => `${at + 1}. ${briefOf(step)}`).join('\n');
  const boxes: StepBox[] = [{ id: 0, name: 'Tools in order', first: list(one), second: list(two) }];
  const all = Array.from({ length: Math.max(one.length, two.length) }, (_, at) => at);
  const differs = all.find(at => !same(at, (left, right) => left.tool === right.tool && sameInputs(left, right)));
  if (differs !== undefined) {
    boxes.push(calls(1, differs, 'the first that differs'));
    // Often only an id or the words of a search are not the same, and the ways part later.
    const other = all.find(at => !same(at, (left, right) => left.tool === right.tool));
    if (other !== undefined && other !== differs) boxes.push(calls(2, other, 'the first with another tool'));
  } else {
    const back = all.find(at => !same(at, (left, right) => (left.output ?? null) === (right.output ?? null)));
    if (back !== undefined) boxes.push(calls(1, back, 'the first that brought back something else'));
  }
  return boxes;
}

/** What Compare cannot know about one side's steps. `name`: "first" or "second". `noSteps`: why its steps are not known. */
export function stepCautions(side: { steps?: RunSteps | null; noSteps?: string | null }, name: 'first' | 'second'): string[] {
  return [
    ...(!side.steps && side.noSteps ? [`What the agent did in the ${name} is not known. ${side.noSteps}`] : []),
    ...(side.steps?.isGoing ? [`The run of the ${name} was still going when its steps were read.`] : []),
  ];
}
