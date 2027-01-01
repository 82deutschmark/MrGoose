/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What a tool for assistants throws when it cannot do what was asked: one whole sentence, which the assistant gets as
 *          the answer. Anything else that is thrown is a fault of the app and is not passed on in its own words.
 * SRP/DRY check: Pass - EngineError(message:) of the Mac app, for the tools only. The screens' own Trouble (arena/page-jobs.ts)
 *          carries a code for the screens and belongs to the Arena's jobs; its isProblem is used here.
 */
import type { Answer } from '../contracts';
import { isProblem } from '../arena/page-jobs';

export class ToolTrouble extends Error {}

/** The value of an answer, or its sentence thrown. */
export function valueOf<Value extends object>(answer: Answer<Value>): Value {
  if (isProblem(answer)) throw new ToolTrouble(answer.problem);
  return answer as Value;
}
