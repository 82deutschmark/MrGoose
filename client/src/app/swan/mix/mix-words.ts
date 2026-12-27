/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What the Mix screen says and colours: the readout of what a click will do, and the places behind which both texts get a colour.
 * SRP/DRY check: Pass - MixReadout and the tints of MixView.swift, without the page. State is mix.store.ts.
 */
import type { TextTint } from '../contracts';
import type { BoardName } from '../board/board-names';
import type { Readout } from '../board/filter-row.component';
import type { MixPlace } from './mix-runner';
import type { MixStore } from './mix.store';

/** "1 word", "2 words". */
export const wordCount = (count: number): string => (count === 1 ? '1 word' : `${count} words`);

export function readoutFor(store: Pick<MixStore, 'lit' | 'mix' | 'filter'>, over: BoardName | null): Readout {
  const lit = store.lit().size, { looks } = store.mix();
  // A name that is only one step of a longer look stays there, so a click adds it on its own.
  const isIn = over !== null && looks.some(look => look.length === 1 && look[0].id === over.id);
  const setting = over?.param ? `, with a setting (${over.param.label})` : '';
  return {
    click: lit ? `Click to give it to ${wordCount(lit)}` : isIn ? 'Click to take it out of The Rest' : 'Click to add it to The Rest',
    shift: lit ? 'Shift-click to put it after what they have' : looks.length ? 'Shift-click to put it after the last one, as another step' : '',
    about: over ? `${over.label}${setting}: ${over.note}` : store.filter.matches()?.size === 0 ? `No name fits “${store.filter.query()}”.` : '',
  };
}

// The colours behind words, the same in both texts.
const faded = (colour: string, percent: number) => `color-mix(in srgb, var(${colour}) ${percent}%, transparent)`;
const LIT = faded('--swan-lit', 40), BY_HAND = faded('--swan-accent', 35), SLIDER = faded('--swan-accent', 13);

type Shown = Pick<MixStore, 'words' | 'lit' | 'byHand' | 'changes'>;

/** In the message. The later one wins where two are at the same place. */
export function messageTints(store: Shown): TextTint[] {
  const words = store.words();
  const tinted = (numbers: number[], colour: string) => numbers.sort((one, other) => one - other)
    .flatMap(number => (words[number] ? [{ start: words[number].start, length: words[number].text.length, colour }] : []));
  return [...store.changes().filter(change => !change.isByHand).map(({ before }) => ({ ...before, colour: SLIDER })),
    ...tinted(Object.keys(store.byHand()).map(Number), BY_HAND), ...tinted([...store.lit()], LIT)];
}

export function mixedTints(store: Shown): TextTint[] {
  const words = store.words(), lit = [...store.lit()].flatMap(number => (words[number] ? [words[number]] : []));
  const isLit = ({ start, length }: MixPlace) => lit.some(word => word.start < start + length && start < word.start + word.text.length);
  return store.changes().map(({ before, after, isByHand }) => ({ ...after, colour: isLit(before) ? LIT : isByHand ? BY_HAND : SLIDER }));
}
