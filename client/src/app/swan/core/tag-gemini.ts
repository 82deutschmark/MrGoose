/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: The blocks of the Tags screen as the text of a Gemini generateContent request, to read or copy. Nothing is ever sent from
 *          here. The assistant is called model, results are parts of a user turn, and a result is an object with its text under
 *          "output". Shape: Google's public Python SDK types and its generateContent reference.
 * SRP/DRY check: Pass - names the parts of tag-conversation.ts; json-text.ts prints them.
 */
import { type Printable, overLines } from './json-text';
import type { TagBuilder } from './tag-builder';
import { type TurnPart, alternating, conversationOf } from './tag-conversation';
import type { TagBlock } from './tag-kinds';

/** Google gives no form for these ids, only that a result repeats its call's. */
const callId = (number: number) => `call-${number + 1}`;

export function geminiRequest(blocks: TagBlock[], plain: TagBuilder): string {
  const { system, turns } = conversationOf(blocks, plain);
  return overLines({
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents: alternating(turns).map(({ role, parts }) => ({ role: role === 'user' ? role : 'model', parts: parts.map(partOf) })),
  });
}

function partOf(part: TurnPart): Printable {
  switch (part.kind) {
    case 'text': return { text: part.text };
    case 'thought': return { text: part.text, thought: true };
    case 'call': return { functionCall: { id: callId(part.number), name: part.name, args: part.input ?? { input: part.text } } };
    case 'result': return { functionResponse: { id: callId(part.number), name: part.name, response: { output: part.text } } };
  }
}
