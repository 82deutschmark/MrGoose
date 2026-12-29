/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: Numbers every tool call on Tags and says which call each result answers, so that both can carry one id. The same tree
 *          always gets the same numbers. Also finds the result in a tool turn that has no result block.
 * SRP/DRY check: Pass - which belongs to which. How a number is written is up to each format: tag-builder.ts and the requests.
 */
import type { TagBlock, TagKind } from './tag-kinds';

/** Whether a real result lies anywhere inside. */
const holdsResult = (block: TagBlock): boolean => block.children.some(child => !child.typed && (child.kind === 'result' || holdsResult(child)));

/**
 * A tool turn is what a tool returned, and every format marks that. Without a result block in it, all it holds counts as one, with
 * the turn's own id and name.
 */
export function withResult(turn: TagBlock): TagBlock {
  return turn.typed || holdsResult(turn) ? turn : { ...turn, text: '', children: [{ ...turn, kind: 'result' }] };
}

/** Calls of one `round` were made together: no other turn and no result stands between them. */
interface Found { id: string; kind: TagKind; name: string; round: number; }

/** At the top, everything else is somebody else's turn. */
const goesOn = (block: TagBlock) => !block.typed && (block.kind === 'assistant' || block.kind === 'think' || block.kind === 'call');

/**
 * By block id, from 0. Calls come first, in their order, because Kimi counts the calls of a whole conversation. A result takes the
 * number of a call above it with its name that has no result yet. Results left over then share out the calls left over, and one
 * that finds none gets a new number. Of several calls the latest round comes first, because an earlier one was given up, and in a
 * round the first call. Blocks whose markers are only typed are numbered after the real ones and matched among themselves.
 *
 * `goesInto` leaves out blocks whose insides are only text in a format.
 */
export function callNumbers(blocks: readonly TagBlock[], goesInto: (block: TagBlock) => boolean = () => true): Map<string, number> {
  const real: Found[] = [], typed: Found[] = [];
  let turn = 0;
  const look = (list: readonly TagBlock[], isTyped: boolean, isTop = false): void => {
    for (const block of list) {
      if (isTop && !goesOn(block)) turn++;
      const areTyped = isTyped || block.typed, { id, kind, name, children } = asRead(block, areTyped);
      const found = areTyped ? typed : real;
      if (kind === 'call' || kind === 'result') found.push({ id, kind, name, round: turn + found.filter(one => one.kind === 'result').length });
      if (goesInto(block)) look(children, areTyped);
    }
  };
  look(blocks, false, true);
  const numbers = new Map<string, number>();
  let next = 0;
  for (const found of [real, typed]) {
    for (const { id, kind } of found) if (kind === 'call') numbers.set(id, next++);
    const answered = matched(found);
    for (const { id, kind } of found) if (kind === 'result') numbers.set(id, numbers.get(answered.get(id) ?? '') ?? next++);
  }
  return numbers;
}

/** The id of the call that each result answers, by the result's own. */
function matched(found: readonly Found[]): Map<string, string> {
  const answers = new Map<string, string>(), taken = new Set<string>();
  for (const byName of [true, false]) {
    for (const [at, { id, kind, name }] of found.entries()) {
      if (kind !== 'result' || answers.has(id)) continue;
      const open = found.slice(0, at).filter(one => one.kind === 'call' && !taken.has(one.id) && (!byName || one.name === name));
      const call = open.find(one => one.round === open.at(-1)?.round);
      if (!call) continue;
      answers.set(id, call.id);
      taken.add(call.id);
    }
  }
  return answers;
}

const asRead = (block: TagBlock, isTyped: boolean): TagBlock => block.kind === 'tool' && !isTyped ? withResult(block) : block;
