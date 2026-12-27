/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Things saved under a name, the mixes of Mix and the tones of Tone: one of each name, sorted as people sort names, and the
 *          menu that uses or forgets one.
 * SRP/DRY check: Pass - the list and its menu once for both screens. Asking for the name is kit/save-name.component.ts.
 */
import type { MenuEntry } from '../contracts';

interface Named { name: string; }

/** Over an older one of the same name. */
export function savedWith<Item extends Named>(all: readonly Item[], item: Item): Item[] {
  return [...all.filter(one => one.name !== item.name), item].sort((one, other) => one.name.localeCompare(other.name, undefined, { numeric: true, sensitivity: 'base' }));
}
export const savedWithout = <Item extends Named>(all: readonly Item[], name: string): Item[] => all.filter(one => one.name !== name);

export function savedEntries(all: readonly Named[]): MenuEntry[] {
  const list = (does: string): MenuEntry[] => all.map(({ name }, index) => ({ kind: 'item', id: `${does}:${index}`, label: name }));
  return [...list('use'), { kind: 'divider' }, { kind: 'group', label: 'Forget', entries: list('forget') }];
}

/** Which one an entry of that menu is about, and what to do with it. */
export function savedPick<Item extends Named>(all: readonly Item[], id: string): { item: Item; forgets: boolean } | null {
  const [does, index] = id.split(':'), item = all[Number(index)];
  return item ? { item, forgets: does === 'forget' } : null;
}
