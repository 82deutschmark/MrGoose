/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Undo and redo for what a screen's store holds. A store makes one, hands it the state before each change, and sets
 *          the state it gets back. Text boxes keep the history of their own typing; this is for everything else.
 * SRP/DRY check: Pass - keeps states and names, knows nothing of what is in them. TransformChain's undo is tied to its chain.
 */
import { signal } from '@angular/core';
import type { SwanUndo } from '../contracts';

interface Step<State> { state: State; name: string; }

const MOST = 200;

export class UndoStack<State> implements SwanUndo<State> {
  private readonly done = signal<readonly Step<State>[]>([]);
  private readonly undone = signal<readonly Step<State>[]>([]);

  remember(before: State, name: string): void {
    this.done.update(steps => [...steps, { state: before, name }].slice(-MOST));
    this.undone.set([]);
  }

  undo(now: State): State | null { return move(this.done, this.undone, now); }
  redo(now: State): State | null { return move(this.undone, this.done, now); }

  clear(): void {
    this.done.set([]);
    this.undone.set([]);
  }

  get canUndo(): boolean { return this.done().length > 0; }
  get canRedo(): boolean { return this.undone().length > 0; }
  get undoName(): string { return this.done().at(-1)?.name ?? ''; }
  get redoName(): string { return this.undone().at(-1)?.name ?? ''; }
}

/** Takes the last step of one side and puts the present state on the other under the same name. */
function move<State>(from: Steps<State>, to: Steps<State>, now: State): State | null {
  const step = from().at(-1);
  if (!step) return null;
  from.update(steps => steps.slice(0, -1));
  to.update(steps => [...steps, { state: now, name: step.name }]);
  return step.state;
}
type Steps<State> = ReturnType<typeof signal<readonly Step<State>[]>>;
