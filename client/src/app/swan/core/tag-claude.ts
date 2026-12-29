/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: The blocks of the Tags screen as the text of a Claude Messages request, to read or copy. Nothing is ever sent from here.
 *          Tool results sit in a user turn, before any words, and neighbouring turns with one role become one. Shape: the Messages
 *          reference and the pages on tool use at platform.claude.com/docs. First ported from `messages` in TagBlocks.swift.
 * SRP/DRY check: Pass - names the parts of tag-conversation.ts; json-text.ts prints them.
 */
import { type Printable, overLines } from './json-text';
import type { TagBuilder } from './tag-builder';
import { type ChatTurn, type TurnPart, alternating, conversationOf, serialId } from './tag-conversation';
import type { TagBlock } from './tag-kinds';

const callId = (number: number) => serialId('toolu_01', number, 22);

export function claudeRequest(blocks: TagBlock[], plain: TagBuilder): string {
  const { system, turns } = conversationOf(blocks, plain);
  return overLines({ ...(system ? { system } : {}), messages: alternating(turns).map(({ role, parts }) => ({ role, content: resultsFirst(parts).map(contentOf) })) });
}

/** The API refuses words before a result in the same turn. */
const resultsFirst = (parts: ChatTurn['parts']) => [...parts.filter(part => part.kind === 'result'), ...parts.filter(part => part.kind !== 'result')];

function contentOf(part: TurnPart): Printable {
  switch (part.kind) {
    case 'text': return { type: 'text', text: part.text };
    case 'thought': return { type: 'thinking', thinking: part.text, signature: '' };
    case 'call': return { type: 'tool_use', id: callId(part.number), name: part.name, input: part.input ?? { input: part.text } };
    case 'result': return { type: 'tool_result', tool_use_id: callId(part.number), content: part.text };
  }
}
