/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: One step of a run in words: what it is called, what a tool was given, what is said when nothing came back or the output
 *          was cut, the whole step, and the step on one line for a list. The wording is Swan Singer's to the letter, because it
 *          goes into evidence files that both apps check. Ported from RunStep in RunSteps.swift.
 * SRP/DRY check: Pass - one step only. Putting a run in order and saying a whole run is run-steps.ts; where your own text turns up
 *          in a step is step-marks.ts, which needs what a tool was given and so reads it here.
 */
import type { RunStep } from '../contracts';
import { charactersOf, firstCharacters, hasCharacters } from './characters';

/** "mcp__mail__search_mails" is the Arena's way of writing the tool "search mails" of "mail". */
export function readable(tool: string): string {
  const parts = (tool.startsWith('mcp__') ? tool.slice(5) : tool).split('__').map(part => part.replaceAll('_', ' ').replace(/^[\p{Zs}\t]+|[\p{Zs}\t]+$/gu, '')).filter(Boolean);
  return parts.length ? parts.join(': ') : 'A tool without a name';
}

/** Such as "mail: search mails", or "The agent said". */
export function titleOf(step: RunStep): string {
  switch (step.kind) {
    case 'asked': return 'The agent was asked';
    case 'said': return 'The agent said';
    case 'back': return 'Came back from a tool';
    case 'fault': return 'Something went wrong in the sandbox';
    case 'tool': return readable(step.tool);
  }
}

/** What the tool was given, one name to a line. */
export function givenOf(step: RunStep): string { return given(step, '\n'); }
function given(step: RunStep, between: string): string { return step.inputs.map(input => input.name ? `${input.name}: ${input.text}` : input.text).join(between); }

/** Said in place of an output that is not there. */
export function nothingOf(step: RunStep): string {
  return ['', 'done'].includes(step.status) ? 'Nothing came back, or the Arena did not keep it.' : `Nothing came back. The Arena calls it ${step.status}.`;
}

/** Said below an output that was cut. Null when all of it was kept. */
export function cutOf(step: RunStep): string | null { return step.left > 0 ? `The last ${step.left} characters were too many to keep.` : null; }

/** All of it. A piece longer than `longest` is cut, and says so. */
export function fullOf(step: RunStep, longest = Number.POSITIVE_INFINITY): string {
  const short = (text: string): string => {
    if (!Number.isFinite(longest) || !hasCharacters(text, longest + 1)) return text;
    return `${firstCharacters(text, longest)}… and ${charactersOf(text).length - longest} more characters`;
  };
  const head = `${step.number != null ? `${step.number}. ` : ''}${titleOf(step)}`;
  if (step.kind !== 'tool') return `${head}\n${short(step.text)}`;
  const parts = [head, step.inputs.length ? short(givenOf(step)) : null, step.output != null ? `Came back:\n${short(step.output)}` : nothingOf(step), cutOf(step)];
  return parts.filter((part): part is string => part !== null).join('\n');
}

/** On one line, for a list. */
export function briefOf(step: RunStep, most = 160): string {
  const line = (text: string): string => {
    const words = firstCharacters(text, most * 4).split(/\s+/).filter(Boolean).join(' ');
    return hasCharacters(words, most + 1) ? `${firstCharacters(words, most)}…` : words;
  };
  if (step.kind !== 'tool') return `${titleOf(step)}: ${line(step.text)}`;
  return step.inputs.length ? `${titleOf(step)} (${line(given(step, ', '))})` : titleOf(step);
}
