/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What the board asks of the screen it stands on, and the name under the pointer. That one has a signal of its own, so
 *          moving the pointer draws the readout again and not the board.
 * SRP/DRY check: Pass - BoardOwner and BoardPointer in TransformBoard.swift. Types and one signal.
 */
import { type Signal, type WritableSignal, signal } from '@angular/core';
import type { BoardGroup, BoardName } from './board-names';

/** Implemented by transform/transform.store.ts and mix/mix.store.ts. */
export interface BoardOwner {
  readonly groups: Signal<BoardGroup[]>;
  /** The names in use where the next click goes. */
  readonly current: Signal<ReadonlySet<string>>;
  /** What Return in the filter box picks. */
  readonly firstMatch: Signal<string | null>;
  isFaint(id: string): boolean;
  /** A click on a name, or a Shift-click when `adding`. */
  pick(id: string, adding: boolean): void;
}

export type BoardPointer = WritableSignal<BoardName | null>;
export const boardPointer = (): BoardPointer => signal<BoardName | null>(null);
