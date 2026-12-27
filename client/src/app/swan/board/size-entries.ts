/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: "Transform Names" as entries of a menu: how big the names on the board are. On the Mac it is in the View menu, which this
 *          window does not have, so the menus of Transform and Mix carry it.
 * SRP/DRY check: Pass - entries and reading a picked one. The sizes are board-layout.ts, the choice is kept by board.store.ts.
 */
import type { MenuEntry } from '../contracts';
import { SIZE_CHOICES, type SizeChoice } from './board-layout';

const PREFIX = 'size:';

export function sizeEntries(chosen: SizeChoice): MenuEntry {
  return { kind: 'group', label: 'Transform Names', entries: SIZE_CHOICES.map(({ id, label }) => ({ kind: 'item', id: PREFIX + id, label, ticked: id === chosen })) };
}

/** The size an entry stands for, or null when it is another entry. */
export function sizeOfEntry(id: string): SizeChoice | null {
  return SIZE_CHOICES.find(choice => PREFIX + choice.id === id)?.id ?? null;
}
