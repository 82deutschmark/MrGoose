/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Decides which words of a message change, and into what: the ones set by hand, and out of the rest as many as the slider
 *          asks for. Used by the Mix screen. Places are UTF-16 offsets, as text boxes count.
 * SRP/DRY check: Pass - Mixer.swift, choosing only. Changing a piece is mix-runner.ts; comparing two rows is core/text-changes.ts;
 *          finding words and what the slider must leave alone is message-words.ts.
 */
import type { ChainStep } from '../contracts';
import { changesBetween } from '../core/text-changes';
import type { MixWord } from './message-words';

/** What a word turns into: one name from the board, or several run one after another. Empty: it stays as it is, whatever the slider says. */
export type Look = readonly ChainStep[];
export const PLAIN: Look = [];
/** By the number of the word. */
export type Looks = Readonly<Partial<Record<number, Look>>>;

/** How the words that are not set by hand change. Nothing in it belongs to one message, so it can be saved and used again. */
export interface Mix {
  /** Each word that changes gets one of them, about as many words each. */
  looks: Look[];
  /** The share of those words that changes, from 0 to 1. */
  amount: number;
  /** Neighbours with the same look are changed as one piece, with the space between them. */
  joins: boolean;
}
export const NO_MIX: Mix = { looks: [], amount: 0.4, joins: false };

/** A piece of the message that is changed in one go: a word, or neighbours joined. `first` and `last` are its words, by number. */
export interface MixRun { start: number; end: number; text: string; look: Look; first: number; last: number; }

/** The same steps with the same settings give the same key. */
export const lookKey = (look: Look): string => JSON.stringify(look.map(step => [step.id, step.param ?? null]));
export const isSameLook = (one: Look, other: Look): boolean => lookKey(one) === lookKey(other);
/** In the order of the words. */
export const entriesOf = (looks: Looks): [word: number, look: Look][] => Object.entries(looks).map(([word, look]) => [Number(word), look!]);

/** The look of every word that has one. Raising the amount only adds words, and typing elsewhere in the message does not deal them
 *  out anew. Another `shuffle` picks others. */
export function looksFor(words: readonly MixWord[], byHand: Looks, mix: Mix, shuffle: number): Looks {
  if (!mix.looks.length || mix.amount <= 0) return byHand;
  const seen = new Map<string, number>(), queue: { number: bigint; word: number }[] = [];
  words.forEach((word, index) => {
    const text = word.text.toLowerCase(), time = seen.get(text) ?? 0;
    seen.set(text, time + 1);
    if (!word.isKept) queue.push({ number: numberOf(text, time, shuffle), word: index });
  });
  queue.sort((one, other) => (one.number < other.number ? -1 : one.number > other.number ? 1 : one.word - other.word));
  // The tiny bit less keeps 55% of 100 words at 55, which multiplies out to slightly more than that.
  const count = Math.max(0, Math.ceil(queue.length * Math.min(mix.amount, 1) - 1e-9));
  const looks: Partial<Record<number, Look>> = { ...byHand };
  // Out of the word's own number, not its turn in the queue. By turns, one new word would change the look of every word behind it.
  // Words set by hand keep their place in it. Without them, setting one word would change or free another.
  for (const pick of queue.slice(0, count)) looks[pick.word] ??= mix.looks[Number(pick.number % BigInt(mix.looks.length))];
  return looks;
}

/** What may stand between two words that are changed as one piece: spaces and punctuation, no line breaks. */
const JOINABLE = /^[\p{Zs}\t\p{P}]*$/u;

/** The pieces to change, in order. Words that stay as they are have none. */
export function runsIn(text: string, words: readonly MixWord[], looks: Looks, joins: boolean): MixRun[] {
  const runs: MixRun[] = [];
  words.forEach((word, index) => {
    const look = looks[index];
    if (!look?.length) return;
    const end = word.start + word.text.length, before = runs.at(-1);
    // An unset word in between, kept or not, breaks the run, because only the word right before this one counts.
    if (joins && before?.last === index - 1 && isSameLook(before.look, look) && JOINABLE.test(text.slice(before.end, word.start))) {
      runs[runs.length - 1] = { ...before, end, text: text.slice(before.start, end), last: index };
    } else runs.push({ start: word.start, end, text: word.text, look, first: index, last: index });
  });
  return runs;
}

/** What belongs to words, moved along with them after the message was edited. */
export function carry(looks: Looks, old: readonly MixWord[], now: readonly MixWord[]): Looks {
  const all = entriesOf(looks);
  if (!all.length) return looks;
  // Almost every edit is in one spot, so the start and the end are the same and only the middle needs comparing.
  const shorter = Math.min(old.length, now.length);
  let start = 0, end = 0;
  while (start < shorter && old[start].text === now[start].text) start++;
  while (end < shorter - start && old[old.length - 1 - end].text === now[now.length - 1 - end].text) end++;
  const oldEnd = old.length - end, newEnd = now.length - end;

  const moved: Partial<Record<number, Look>> = {};
  for (const [word, look] of all) {
    if (word < start) moved[word] = look;
    else if (word >= oldEnd && word < old.length) moved[word + now.length - old.length] = look;
  }
  if (!all.some(([word]) => word >= start && word < oldEnd)) return moved;

  let last = { old: start - 1, now: start - 1 };
  for (const pair of [...stayed(old, start, oldEnd, now, start, newEnd), { old: oldEnd, now: newEnd }]) {
    // One word where there was one word: a typo was fixed, so it keeps its look.
    const fixed = pair.old - last.old === 2 && pair.now - last.now === 2 ? looks[last.old + 1] : undefined;
    if (fixed) moved[last.now + 1] = fixed;
    const look = pair.old < oldEnd ? looks[pair.old] : undefined;
    if (look) moved[pair.now] = look;
    last = pair;
  }
  return moved;
}

/** Which word became which, in order, for the words that are in both lists. */
function stayed(old: readonly MixWord[], oldStart: number, oldEnd: number, now: readonly MixWord[], newStart: number, newEnd: number): { old: number; now: number }[] {
  const numbers = new Map<string, number>();
  const numbered = (words: readonly MixWord[], from: number, to: number) => words.slice(from, to).map((word, index) => {
    if (!numbers.has(word.text)) numbers.set(word.text, numbers.size);
    return { place: from + index, number: numbers.get(word.text)! };
  });
  const before = numbered(old, oldStart, oldEnd), after = numbered(now, newStart, newEnd);
  // Words that are only on one side cannot match. Without them a whole new message is compared quickly too.
  const inBefore = new Set(before.map(word => word.number)), inAfter = new Set(after.map(word => word.number));
  const left = before.filter(word => inAfter.has(word.number)), right = after.filter(word => inBefore.has(word.number));
  const changes = changesBetween(left.map(word => word.number), right.map(word => word.number));
  const isIn = (place: number, side: 'left' | 'right') => changes.some(change => place >= change[side].from && place < change[side].to);
  const kept = left.filter((_, index) => !isIn(index, 'left')), arrived = right.filter((_, index) => !isIn(index, 'right'));
  return kept.map((word, index) => ({ old: word.place, now: arrived[index].place }));
}

const ALL_BITS = 0xffff_ffff_ffff_ffffn;

/** A word's place in the queue for the slider, the same after every start of the app. */
function numberOf(text: string, time: number, shuffle: number): bigint {
  const tail = new DataView(new ArrayBuffer(16));
  tail.setBigInt64(0, BigInt(time), true);
  tail.setBigInt64(8, BigInt(shuffle), true);
  let hash = 0xcbf2_9ce4_8422_2325n;   // FNV-1a
  for (const byte of [...new TextEncoder().encode(text), ...new Uint8Array(tail.buffer)]) hash = ((hash ^ BigInt(byte)) * 0x0000_0100_0000_01b3n) & ALL_BITS;
  // FNV alone leaves similar words close together. This is MurmurHash3's last step, which spreads them out.
  hash = ((hash ^ (hash >> 33n)) * 0xff51_afd7_ed55_8ccdn) & ALL_BITS;
  hash = ((hash ^ (hash >> 33n)) * 0xc4ce_b9fe_1a85_ec53n) & ALL_BITS;
  return hash ^ (hash >> 33n);
}
