/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What an evidence file says under "### What the agent did" for one attempt: every step whole, however long. Outputs hold
 *          web pages and mails, so each stands in a fence of its own. Byte for byte what Swan Singer writes, so each app can check
 *          the other's file. Ported from the steps part of Evidence.swift.
 * SRP/DRY check: Pass - the rest of the file, its checksum and its check are compare/evidence.ts; how a step reads is step-words.ts,
 *          the line on top is run-steps.ts, fences are markup.ts.
 */
import type { RunSteps } from '../contracts';
import { fenced } from './markup';
import { REBUILT, headlineOf } from './run-steps';
import { cutOf, givenOf, nothingOf, titleOf } from './step-words';

/** The heading of the section, which stands after "### Judge" in each attempt. */
export const DID_HEADING = '### What the agent did';

/** The paragraphs under the heading, to be joined with an empty line between them like the rest of the attempt. `noSteps`: why the
 *  steps are not known, where that is known. */
export function didOf(side: { steps?: RunSteps | null; noSteps?: string | null }): string[] {
  const { steps } = side;
  if (!steps) return [`Not known. ${side.noSteps ?? 'The steps were not read.'}`];
  return [headlineOf(steps), ...(steps.isRebuilt ? [REBUILT] : []), ...steps.list.flatMap(step => {
    const head = `${step.number != null ? `Step ${step.number}. ` : ''}${titleOf(step)}`;
    if (step.kind !== 'tool') return [head, fenced(step.text, 'text')];
    const parts = [head, step.inputs.length ? fenced(givenOf(step), 'text') : null, step.output != null ? `Came back:\n\n${fenced(step.output, 'text')}` : nothingOf(step), cutOf(step)];
    return parts.filter((part): part is string => part !== null);
  })];
}
