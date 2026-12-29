/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: The blocks of the Tags screen as the text of an OpenAI Responses request, the API behind Codex, to read or copy. Nothing
 *          is ever sent from here. Words are messages; thoughts, calls and results are items of their own beside them, and a call's
 *          input is text. Shape: the types in github.com/openai/openai-python and OpenAI's function calling guide.
 * SRP/DRY check: Pass - names the parts of tag-conversation.ts; json-text.ts prints them.
 */
import { type Printable, overLines } from './json-text';
import type { TagBuilder } from './tag-builder';
import { type ChatTurn, conversationOf, serialId } from './tag-conversation';
import type { TagBlock } from './tag-kinds';

const ID_DIGITS = 24;
const callId = (number: number) => serialId('call_', number, ID_DIGITS);

export function openaiRequest(blocks: TagBlock[], plain: TagBuilder): string {
  const { system, turns } = conversationOf(blocks, plain);
  let made = 0;
  const itemId = (start: string) => serialId(start, made++, ID_DIGITS);
  return overLines({ ...(system ? { instructions: system } : {}), input: turns.flatMap(turn => itemsOf(turn, itemId)) });
}

function itemsOf({ role, parts }: ChatTurn, itemId: (start: string) => string): Printable[] {
  const items: Printable[] = [];
  let words: string[] = [];
  const finish = () => {
    if (words.length) items.push(role === 'user'
      ? { type: 'message', role, content: words.map(text => ({ type: 'input_text', text })) }
      : { type: 'message', id: itemId('msg_'), role, status: 'completed', content: words.map(text => ({ type: 'output_text', text, annotations: [] })) });
    words = [];
  };
  for (const part of parts) {
    if (part.kind === 'text') { words.push(part.text); continue; }
    finish();
    if (part.kind === 'thought') items.push({ type: 'reasoning', id: itemId('rs_'), summary: [{ type: 'summary_text', text: part.text }] });
    else if (part.kind === 'call') items.push({ type: 'function_call', id: itemId('fc_'), call_id: callId(part.number), name: part.name, arguments: part.text, status: 'completed' });
    else items.push({ type: 'function_call_output', call_id: callId(part.number), output: part.text });
  }
  finish();
  return items;
}
