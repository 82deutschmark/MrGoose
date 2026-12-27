/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Changes to a tree of blocks on Tags: change, remove, move, wrap and add inside. Every function gives a new tree and
 *          leaves the old one alone; blocks that did not change stay the same objects. Ported from the Editing part of
 *          TagsModel in TagsView.swift.
 * SRP/DRY check: Pass - trees only. What a block is comes from core/tag-kinds.ts, saving is tags.store.ts.
 */
import { TAG_KINDS, type TagBlock, type TagKind, freshTagBlock, tagBlock } from '../core/tag-kinds';

export interface BlockRow { block: TagBlock; depth: number; }

/** Every block with how deep it lies, from top to bottom. */
export function rowsOf(blocks: readonly TagBlock[], depth = 0): BlockRow[] {
  return blocks.flatMap(block => [{ block, depth }, ...rowsOf(block.children, depth + 1)]);
}

/** The list with other blocks, or none, in place of the one at `at`. */
const replaced = (list: TagBlock[], at: number, ...others: TagBlock[]): TagBlock[] => [...list.slice(0, at), ...others, ...list.slice(at + 1)];

/** Runs a change on the list that holds the block, at its place there. */
function edited(blocks: TagBlock[], id: string, change: (list: TagBlock[], at: number, parent: TagBlock | null) => TagBlock[], parent: TagBlock | null = null): TagBlock[] {
  const at = blocks.findIndex(block => block.id === id);
  if (at !== -1) return change(blocks, at, parent);
  for (const [index, block] of blocks.entries()) {
    const children = edited(block.children, id, change, block);
    if (children !== block.children) return replaced(blocks, index, { ...block, children });
  }
  return blocks;
}

export const changed = (blocks: TagBlock[], id: string, change: Partial<Pick<TagBlock, 'name' | 'text' | 'typed'>>): TagBlock[] =>
  edited(blocks, id, (list, at) => replaced(list, at, { ...list[at], ...change }));

export const removed = (blocks: TagBlock[], id: string): TagBlock[] => edited(blocks, id, (list, at) => replaced(list, at));

/** Changes places with a neighbour in the same list. At the end nothing happens. */
export const moved = (blocks: TagBlock[], id: string, step: 1 | -1): TagBlock[] => edited(blocks, id, (list, at) => {
  const other = list[at + step];
  return other ? replaced(replaced(list, at, other), at + step, list[at]) : list;
});

/** A new block of this kind takes the block's place and holds it. */
export const wrapped = (blocks: TagBlock[], id: string, kind: TagKind): TagBlock[] =>
  edited(blocks, id, (list, at, parent) => replaced(list, at, tagBlock(kind, { children: [list[at]], typed: startsTyped(kind, parent) })));

export const addedInside = (blocks: TagBlock[], id: string, kind: TagKind): TagBlock[] => edited(blocks, id, (list, at) => {
  const block = list[at];
  return replaced(list, at, { ...block, children: [...block.children, { ...freshTagBlock(kind), typed: startsTyped(kind, block) }] });
});

/** Markers inside somebody's content are characters they typed, unless the operator says otherwise. */
function startsTyped(kind: TagKind, parent: TagBlock | null): boolean {
  if (!parent || TAG_KINDS[kind].layer > 2) return false;
  return TAG_KINDS[parent.kind].layer > 2 || parent.kind === 'result' || parent.typed;
}

export const isEmptyBlock = (block: TagBlock): boolean => !block.text && !block.children.length;

/** Whether something kept from an earlier run is a tree this version can show. */
export function isBlockTree(value: unknown): value is TagBlock[] {
  return Array.isArray(value) && value.every((one: Partial<TagBlock> | null) => typeof one?.id === 'string' && typeof one.name === 'string' && typeof one.text === 'string'
    && typeof one.typed === 'boolean' && typeof one.kind === 'string' && Object.hasOwn(TAG_KINDS, one.kind) && isBlockTree(one.children));
}
