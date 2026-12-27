/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The blocks of the Tags screen as the text of a Claude Messages request, to read or copy. Nothing is ever sent from here.
 *          Anthropic does not publish Claude's own markers, so there are no tokens; tool results sit in a user turn, and
 *          neighbouring turns with one role become one. Ported from `messages` in TagBlocks.swift.
 * SRP/DRY check: Pass - blocks to a request and its printer. JSON.stringify is not used for the whole, because long whole numbers in
 *          a tool call, such as channel ids, have to keep every digit.
 */
import { compareExactly } from './characters';
import type { TagBuilder } from './tag-builder';
import type { TagBlock } from './tag-kinds';

/** A number as it was written. */
class NumberText { constructor(readonly digits: string) {} }

type Part = Record<string, unknown>;
interface RequestTurn { role: 'user' | 'assistant'; content: Part[]; }

/** The third argument is newer than TypeScript's own description of JSON.parse. */
const parseKeeping = JSON.parse as (text: string, reviver: (key: string, value: unknown, context: { source: string }) => unknown) => unknown;

/** `plain` writes what stands inside the content. */
export function claudeRequest(blocks: TagBlock[], plain: TagBuilder): string {
  const system: string[] = [], turns: RequestTurn[] = [];
  for (const block of blocks) {
    const content = contentOf(block, plain);
    if (block.kind === 'system' && !block.typed) {
      system.push(...content.map(part => part['text']).filter(text => typeof text === 'string'));
      continue;
    }
    const role = !block.typed && ['assistant', 'think', 'call'].includes(block.kind) ? 'assistant' : 'user', last = turns.at(-1);
    if (last?.role === role) last.content.push(...content); else turns.push({ role, content });
  }
  return printed({ messages: turns, ...(system.length ? { system: system.join('\n\n') } : {}) }, '');
}

function contentOf(block: TagBlock, plain: TagBuilder): Part[] {
  const text = (value: string): Part => ({ type: 'text', text: value });
  const inner = (child: TagBlock) => {
    const made = plain.build([child]).text, { begin } = plain.family;
    return made.startsWith(begin) ? made.slice(begin.length) : made;
  };
  if (block.typed) return [text(inner(block))];
  const body = () => [...(block.text ? [block.text] : []), ...block.children.map(inner)];
  switch (block.kind) {
    case 'think': return [{ type: 'thinking', thinking: body().join('\n'), signature: '' }];
    case 'call': return [{ type: 'tool_use', id: 'toolu_00001', name: block.name, input: objectIn(body().join('')) ?? { input: body().join('\n') } }];
    case 'result': return [{ type: 'tool_result', tool_use_id: 'toolu_00001', content: body().join('\n') }];
    case 'system':
    case 'user':
    case 'assistant':
    case 'tool': return [...(block.text ? [text(block.text)] : []), ...block.children.flatMap(child => contentOf(child, plain))];
    default: return [text(inner(block))];
  }
}

function objectIn(text: string): object | null {
  try {
    const value = parseKeeping(text, (_key, one, context) => typeof one === 'number' ? new NumberText(context.source) : one);
    return typeof value === 'object' && !Array.isArray(value) && !(value instanceof NumberText) ? value : null;
  } catch { return null; }
}

/** Over several lines, two spaces for each level, keys in alphabetical order and a space on both sides of the colon, as on the Mac. */
function printed(value: unknown, indent: string): string {
  if (value instanceof NumberText) return value.digits;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  const inside = `${indent}  `;
  const [open, close, lines] = Array.isArray(value)
    ? ['[', ']', value.map(one => printed(one, inside))]
    : ['{', '}', Object.entries(value).sort(([one], [other]) => compareExactly(one, other)).map(([key, one]) => `${JSON.stringify(key)} : ${printed(one, inside)}`)];
  return lines.length ? `${open}\n${lines.map(line => inside + line).join(',\n')}\n${indent}${close}` : `${open}\n\n${indent}${close}`;
}
