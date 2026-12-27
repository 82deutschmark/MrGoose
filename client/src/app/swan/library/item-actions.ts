/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What can be done with one item as a whole: duplicate, delete, and for a built-in technique hide, show and "As It Came". The
 *          same in the editor's More menu and on a right-click in the list.
 * SRP/DRY check: Pass - ItemActions in LibraryView.swift. The changes themselves are library.store.ts.
 */
import type { LibraryId, LibraryItem, MenuEntry } from '../contracts';
import type { LibraryStore } from './library.store';
import { isBuiltIn } from './techniques';

export function actionsFor(one: LibraryItem | null): MenuEntry[] {
  if (!one) return [];
  const duplicate: MenuEntry[] = one.kind === 'source' ? [] : [{ kind: 'item', id: 'duplicate', label: 'Duplicate' }];
  if (one.kind === 'technique' && isBuiltIn(one.item.id)) {
    return [...duplicate, { kind: 'item', id: 'hide', label: one.item.isHidden ? 'Show in the List' : 'Hide' },
      { kind: 'item', id: 'restore', label: 'As It Came', disabled: one.item.changed === undefined }];
  }
  return [...duplicate, ...(duplicate.length ? [{ kind: 'divider' } as const] : []), { kind: 'item', id: 'delete', label: 'Delete', danger: true }];
}

export function runAction(store: LibraryStore, id: LibraryId, action: string): void {
  const one = store.item(id);
  if (action === 'duplicate') store.duplicate(id);
  if (action === 'delete') void store.delete(id);
  if (action === 'restore') store.restore(id);
  if (action === 'hide' && one?.kind === 'technique') store.edit({ kind: 'technique', item: { ...one.item, isHidden: !one.item.isHidden, changed: new Date().toISOString() } });
}
