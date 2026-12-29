/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: The blocks of the Tags screen as the turns every chat API knows: words, thoughts, tool calls and results, each with its
 *          number. What stands inside content is only text for an API and is written out here.
 * SRP/DRY check: Pass - blocks to turns, shared by tag-claude.ts, tag-openai.ts and tag-gemini.ts, which only name the parts.
 */
import { type JsonObject, objectIn } from './json-text';
import type { TagBuilder } from './tag-builder';
import { callNumbers, withResult } from './tag-calls';
import { TAG_KINDS, type TagBlock } from './tag-kinds';

export type TurnPart =
  | { kind: 'text'; text: string }
  | { kind: 'thought'; text: string }
  /** `input` is null when the text is no JSON object. */
  | { kind: 'call'; number: number; name: string; text: string; input: JsonObject | null }
  | { kind: 'result'; number: number; name: string; text: string };
export interface ChatTurn { role: 'user' | 'assistant'; parts: TurnPart[]; }
/** An API takes the system text outside the turns. "" when there is none. */
export interface Conversation { system: string; turns: ChatTurn[]; }

const isTurn = (block: TagBlock) => !block.typed && TAG_KINDS[block.kind].layer === 1;
const isPart = (block: TagBlock) => !block.typed && TAG_KINDS[block.kind].layer === 2;

/** `plain` writes what stands inside the content. */
export function conversationOf(blocks: TagBlock[], plain: TagBuilder): Conversation {
  const numbers = callNumbers(blocks, block => isTurn(block) && block.kind !== 'system');

  /** A call without any input still has an empty object. */
  const partOf = (block: TagBlock): TurnPart => {
    const { name } = block, text = plain.textInside(block.text, block.children), number = numbers.get(block.id) ?? 0;
    if (block.kind === 'think') return { kind: 'thought', text };
    if (block.kind === 'result') return { kind: 'result', number, name, text };
    const input = text.trim() ? text : '{}';
    return { kind: 'call', number, name, text: input, input: objectIn(input) };
  };
  /** Content that stands together is one text, as it is in a turn of a model's own format. `isOnlyText`: thoughts and calls are content too. */
  const partsOf = (text: string, children: TagBlock[], isOnlyText = false): TurnPart[] => {
    const parts: TurnPart[] = [];
    let words = text, content: TagBlock[] = [];
    const finish = () => {
      const written = plain.textInside(words, content);
      if (written) parts.push({ kind: 'text', text: written });
      words = '';
      content = [];
    };
    for (const child of children) {
      if (!isTurn(child) && (isOnlyText || !isPart(child))) { content.push(child); continue; }
      finish();
      if (isPart(child)) parts.push(partOf(child));
      else { const turn = child.kind === 'tool' ? withResult(child) : child; parts.push(...partsOf(turn.text, turn.children, isOnlyText)); }
    }
    finish();
    return parts;
  };

  const system: string[] = [], turns: ChatTurn[] = [];
  let loose: TagBlock[] = [];
  const finish = () => {
    if (loose.length) turns.push({ role: 'user', parts: partsOf('', loose) });
    loose = [];
  };
  for (const block of blocks) {
    if (!isTurn(block) && !isPart(block)) { loose.push(block); continue; }
    finish();
    // An API's system text has no parts, so a call in it is written out like one inside content.
    const isSystem = block.kind === 'system', parts = partsOf('', [block], isSystem);
    if (isSystem) system.push(...parts.map(part => part.text));
    else turns.push(...sided(block.kind === 'assistant' ? 'assistant' : 'user', parts));
  }
  finish();
  return { system: system.join('\n\n'), turns };
}

/** Only the assistant thinks and calls, and only the other side answers a call, whichever turn a block was put in. */
function sided(role: ChatTurn['role'], parts: TurnPart[]): ChatTurn[] {
  const roles = { text: role, thought: 'assistant', call: 'assistant', result: 'user' } as const;
  return parts.length ? alternating(parts.map(part => ({ role: roles[part.kind], parts: [part] }))) : [{ role, parts }];
}

/** Neighbours with one role as one turn, for an API whose roles take turns. */
export function alternating(turns: ChatTurn[]): ChatTurn[] {
  const out: ChatTurn[] = [];
  for (const { role, parts } of turns) {
    const last = out.at(-1);
    if (last?.role === role) last.parts.push(...parts); else out.push({ role, parts: [...parts] });
  }
  return out;
}

/** An id of the length an API gives its own, the same every time for the same number. */
export const serialId = (start: string, number: number, digits: number): string => start + String(number + 1).padStart(digits, '0');
