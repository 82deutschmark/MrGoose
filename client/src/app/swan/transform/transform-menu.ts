/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Transform menu of the Mac's menu bar, as a menu on the screen, and its shortcuts. Undo and Redo, which the Mac has under
 *          Edit, and the size of the names, which it has under View, are in it too.
 * SRP/DRY check: Pass - TransformCommands in TransformView.swift: entries, keys, and which call each one is. The work is the store's.
 */
import type { EngineCatalog, EngineTag, KeyRow, MenuEntry } from '../contracts';
import type { SizeChoice } from '../board/board-layout';
import { undoEntries, undoKeys } from '../board/screen-undo';
import { sizeEntries } from '../board/size-entries';
import { TOKEN_FAMILIES, familySnippets } from '../core/token-families';
import { rowOf } from '../shell/key-rows';
import type { TransformStore } from './transform.store';

interface Command { id: string; label: string; keys?: string; isOff?: (store: TransformStore) => boolean; run: (store: TransformStore, find: () => void) => void; }

const isAdding = (store: TransformStore) => store.lit() === null;
const withLit = (work: (store: TransformStore, key: string) => void) => (store: TransformStore) => { const key = store.lit(); if (key !== null) work(store, key); };

const COMMANDS: readonly (Command | null)[] = [
  { id: 'copy', label: 'Copy Output', keys: 'Ctrl+Shift+C', isOff: store => !store.hasOutput(), run: store => store.copyOutput() },
  { id: 'use', label: 'Use Output as Input', keys: 'Ctrl+Shift+U', isOff: store => !store.hasOutput(), run: store => store.useOutputAsInput() },
  { id: 'link', label: 'Copy Link to Chain', isOff: store => store.hasOwnNames(), run: store => void store.copyLink() },
  null,
  { id: 'find', label: 'Find a Transform', keys: 'Ctrl+L', run: (_, find) => find() },
  { id: 'add', label: 'Add a Step', keys: 'Ctrl+K', run: store => store.light(null) },
  { id: 'before', label: 'Light Step Before', keys: 'Ctrl+[', run: store => store.lightNext(-1) },
  { id: 'after', label: 'Light Step After', keys: 'Ctrl+]', run: store => store.lightNext(1) },
  null,
  { id: 'left', label: 'Move Step Left', keys: 'Ctrl+Alt+[', isOff: store => !store.canMove(store.lit(), -1), run: withLit((store, key) => store.move(key, -1)) },
  { id: 'right', label: 'Move Step Right', keys: 'Ctrl+Alt+]', isOff: store => !store.canMove(store.lit(), 1), run: withLit((store, key) => store.move(key, 1)) },
  { id: 'duplicate', label: 'Duplicate Step', isOff: isAdding, run: withLit((store, key) => store.duplicate(key)) },
  { id: 'remove', label: 'Remove Step', keys: 'Ctrl+Shift+Backspace', isOff: store => isAdding(store) || store.steps().length < 2, run: withLit((store, key) => store.remove(key)) },
  { id: 'clear', label: 'Clear Chain', isOff: store => store.steps().length < 2, run: store => store.clearChain() },
];

export function transformEntries(store: TransformStore, size: SizeChoice): MenuEntry[] {
  return [
    ...undoEntries(store), { kind: 'divider' },
    ...COMMANDS.map((command): MenuEntry => (command
      ? { kind: 'item', id: command.id, label: command.label, hint: command.keys, disabled: command.isOff?.(store) ?? false } : { kind: 'divider' })),
    { kind: 'divider' }, sizeEntries(size),
  ];
}

export function runEntry(id: string, store: TransformStore, find: () => void): void {
  if (id === 'undo') store.undo();
  else if (id === 'redo') store.redo();
  else COMMANDS.find(command => command?.id === id)?.run(store, find);
}

export function transformKeys(store: TransformStore, find: () => void): KeyRow[] {
  return [...undoKeys(store), ...COMMANDS.flatMap(command => (command?.keys ? [rowOf(command.keys, () => { if (!command.isOff?.(store)) command.run(store, find); })] : []))];
}

/** The Tags menu: the engine's general tags by group, then the speaker markers of each model family. An entry's id says which. */
export function tagEntries(catalog: EngineCatalog | null): { entries: MenuEntry[]; tagOf: (id: string) => EngineTag | undefined } {
  const tags = catalog?.tags ?? [], families = TOKEN_FAMILIES.map(family => ({ name: family.name, tags: familySnippets(family) }));
  const all: EngineTag[] = [];
  const group = (label: string, some: EngineTag[]): MenuEntry => ({
    kind: 'group', label, entries: some.map(tag => ({ kind: 'item', id: String(all.push(tag) - 1), label: tag.label })),
  });
  const general = (catalog?.tagGroups ?? []).map(name => group(name, tags.filter(tag => tag.group === name)));
  const entries = [...general, ...(general.length ? [{ kind: 'divider' } as const] : []), ...families.map(family => group(family.name, family.tags))];
  return { entries, tagOf: id => all[Number(id)] };
}
