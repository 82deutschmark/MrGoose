/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What Transform, Mix and Tone share about Undo: the keys, the menu's entries, and leaving the big text box after a change,
 *          because that box has an Undo of its own and the next one should be about what was done last.
 * SRP/DRY check: Pass - keys and focus only. The stack is kit/undo-stack.ts; what a step brings back is each store's.
 */
import type { KeyRow, MenuEntry } from '../contracts';
import { rowOf } from '../shell/key-rows';

export interface CanUndo {
  readonly undoName: string;
  readonly redoName: string;
  undo(): void;
  redo(): void;
}

/** Not out of a box of one line, such as a setting that is being typed. */
export function leaveTextBox(): void {
  if (document.activeElement instanceof HTMLTextAreaElement) document.activeElement.blur();
}

/** While a text box has the keyboard, these are the box's own. */
export function undoKeys(store: CanUndo): KeyRow[] {
  return [rowOf('Ctrl+Z', () => store.undo()), rowOf('Ctrl+Shift+Z', () => store.redo()), rowOf('Ctrl+Y', () => store.redo())].map(row => ({ ...row, inText: false }));
}

export function undoEntries(store: CanUndo): MenuEntry[] {
  return [
    { kind: 'item', id: 'undo', label: `Undo ${store.undoName}`.trim(), hint: 'Ctrl+Z', disabled: !store.undoName },
    { kind: 'item', id: 'redo', label: `Redo ${store.redoName}`.trim(), hint: 'Ctrl+Shift+Z', disabled: !store.redoName },
  ];
}
