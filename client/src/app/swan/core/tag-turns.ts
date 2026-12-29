/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: Lays neighbouring blocks out as a family's published template does before they become text: results that share one turn or
 *          need one each, results inside the assistant's turn, one call in a turn, system text that opens the user's turn or the
 *          whole conversation, and an assistant that goes on without a new marker.
 * SRP/DRY check: Pass - which blocks stand in which turn. What a family wants is data in token-families.json; tag-builder.ts writes it.
 */
import { withResult } from './tag-calls';
import type { TagBlock, TagKind } from './tag-kinds';
import type { TokenFamily } from './token-families';

export interface LaidBlock extends TagBlock {
  children: LaidBlock[];
  /** Follows what stands before it directly, without a line of its own. */
  joined?: boolean;
  /** An assistant turn that carries on, so its opening marker is left out. */
  goesOn?: boolean;
}

const isReal = (block: TagBlock | undefined, ...kinds: TagKind[]): boolean => !!block && !block.typed && kinds.includes(block.kind);

/** For a family that has no place for system text but the start, all of it goes there. Only for the blocks of a whole conversation. */
export function systemFirst(blocks: readonly TagBlock[], family: TokenFamily): readonly TagBlock[] {
  return family.systemFirst ? [...blocks.filter(block => isReal(block, 'system')), ...blocks.filter(block => !isReal(block, 'system'))] : blocks;
}

export function laidOut(blocks: readonly LaidBlock[], family: TokenFamily): LaidBlock[] {
  const out: LaidBlock[] = [];
  for (const one of blocks) {
    const block: LaidBlock = isReal(one, 'tool') ? withResult(one) : one, last = out.at(-1);
    if (last && isOneTurn(last, block, family)) out[out.length - 1] = together(last, block, family);
    // The assistant's turn is the only place for a result, also when nothing of the assistant's stands before it.
    else if (family.results === 'inside' && isReal(block, 'tool')) out.push({ ...block, kind: 'assistant' });
    else if (family.results === 'own' && isReal(block, 'tool')) out.push(...split(block, 'result'));
    else if (family.oneCall && isReal(block, 'assistant')) out.push(...split(block, 'call'));
    else if (family.goesOn && isReal(block, 'assistant') && isReal(last, 'tool', 'result', 'assistant')) out.push({ ...block, goesOn: true });
    else out.push(block);
  }
  return out;
}

function isOneTurn(last: LaidBlock, block: LaidBlock, family: TokenFamily): boolean {
  if (family.results === 'shared' && isReal(last, 'tool') && isReal(block, 'tool')) return true;
  if (family.results === 'inside' && isReal(last, 'assistant') && isReal(block, 'assistant', 'tool')) return true;
  if (family.systemFirst && isReal(last, 'system') && isReal(block, 'system')) return true;
  return !!family.systemInUser && isReal(last, 'system') && isReal(block, 'system', 'user');
}

/** The second one's text and blocks go to the end of the first one's turn. */
function together(first: LaidBlock, second: LaidBlock, family: TokenFamily): LaidBlock {
  const between = isReal(first, 'system') ? '\n\n' : '';
  const text: LaidBlock = { id: second.id, kind: 'text', name: '', text: between + second.text, children: [], typed: false, joined: true };
  return { ...first, kind: first.kind === 'system' ? second.kind : first.kind, children: [...first.children, text, ...second.children] };
}

/** A turn for each block of this kind. What stands before the first one stays with it. */
function split(turn: LaidBlock, kind: TagKind): LaidBlock[] {
  const groups: LaidBlock[][] = [[]];
  let hasOne = false;
  for (const child of turn.children) {
    if (isReal(child, kind)) {
      if (hasOne) groups.push([]);
      hasOne = true;
    }
    groups.at(-1)!.push(child);
  }
  if (groups.length === 1) return [turn];
  return groups.map((children, index) => {
    const own = children.find(child => isReal(child, kind))!;
    return { ...turn, children, name: turn.kind === 'tool' && own.name || turn.name, ...(index ? { id: own.id, text: '' } : {}) };
  });
}
