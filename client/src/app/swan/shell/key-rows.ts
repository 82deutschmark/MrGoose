/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Tells whether a press of a key is the one a KeyRow means. The letter decides; where a layout or Shift gives another
 *          letter for the same key, such as "}" for "]", the key's place on the keyboard counts as well. A press with AltGr
 *          types a letter on many keyboards, so it is never a shortcut.
 * SRP/DRY check: Pass - plain functions, no Angular. What the rows do is their owner's business (shell.store.ts).
 */
import type { KeyRow } from '../contracts';

/** What stands on a key without Shift on a US keyboard, by its place. Letters and digits are worked out. */
const BY_PLACE: Record<string, string> = { BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Minus: '-', Equal: '=' };

type Press = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey' | 'getModifierState'>;

export function matches(row: Omit<KeyRow, 'run' | 'inText'>, press: Press): boolean {
  if (press.metaKey || press.getModifierState('AltGraph')) return false;
  if (row.ctrl !== press.ctrlKey || row.shift !== press.shiftKey || row.alt !== press.altKey) return false;
  return row.key === press.key.toLowerCase() || row.key === byPlace(press);
}

function byPlace({ key, code }: Press): string | undefined {
  if (code.startsWith('Digit')) return code.slice(5);
  // On a keyboard with other letters, such as a Russian one. A Latin letter means itself, wherever it stands.
  if (code.startsWith('Key')) return /^[a-z]$/i.test(key) ? undefined : code.slice(3).toLowerCase();
  return BY_PLACE[code];
}

/** A shortcut as the sidebar's help shows it, such as "Ctrl+D". */
export function rowOf(shortcut: string, run: () => void): KeyRow {
  const parts = shortcut.toLowerCase().split('+');
  return { key: parts.at(-1)!, ctrl: parts.includes('ctrl'), shift: parts.includes('shift'), alt: parts.includes('alt'), inText: true, run };
}

const NOT_TYPED_IN = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit']);

/** Whether the keyboard is in a box one can type in. */
export function isInText(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) return !NOT_TYPED_IN.has(target.type);
  return target instanceof HTMLTextAreaElement || target instanceof HTMLElement && target.isContentEditable;
}
