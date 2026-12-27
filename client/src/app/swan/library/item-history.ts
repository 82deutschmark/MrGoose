/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Undo and redo for the library, one item at a time: each step holds one item as it was. Typing in an item lets go of the steps
 *          of that item alone, so the way back of all the others stays.
 * SRP/DRY check: Pass - UndoStack in kit/ keeps whole states and cannot let go of one item's steps. Marks in LibraryModel.swift.
 */
import { computed, signal } from '@angular/core';
import type { LibraryId, LibraryItem } from '../contracts';

export interface ItemStep { id: LibraryId; /** null when it was not there */ before: LibraryItem | null; name: string; }
export type Direction = 'undo' | 'redo';

const MOST = 200;

export class ItemHistory {
  private readonly steps = { undo: signal<readonly ItemStep[]>([]), redo: signal<readonly ItemStep[]>([]) };
  readonly undoName = computed(() => this.steps.undo().at(-1)?.name ?? '');
  readonly redoName = computed(() => this.steps.redo().at(-1)?.name ?? '');

  /** A change of the operator's own. What could be done again is gone after it. */
  remember(step: ItemStep): void {
    this.add('undo', step);
    this.steps.redo.set([]);
  }
  /** The way back of a step that was just undone or done again. */
  add(direction: Direction, step: ItemStep): void { this.steps[direction].update(steps => [...steps, step].slice(-MOST)); }

  take(direction: Direction): ItemStep | null {
    const step = this.steps[direction]().at(-1) ?? null;
    if (step) this.steps[direction].update(steps => steps.slice(0, -1));
    return step;
  }

  forget(id: LibraryId): void {
    for (const steps of Object.values(this.steps)) if (steps().some(step => step.id === id)) steps.update(all => all.filter(step => step.id !== id));
  }
}
