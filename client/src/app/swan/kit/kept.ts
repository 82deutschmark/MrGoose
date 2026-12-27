/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A small setting that stays on this computer, in localStorage under "mg.swan.{name}.v1". Reading it is reading a signal.
 *          It writes only when it is given another value, and it can tell "never saved" from "saved empty", which decides
 *          whether the example text may still be replaced.
 * SRP/DRY check: Pass - remembered() in tools/tool-text.store.ts writes the starting value at once, so it cannot tell the two
 *          apart. Whole documents go through SWAN_BRIDGE.documents, never through here.
 */
import { signal } from '@angular/core';
import type { Kept, KeptFunction } from '../contracts';

export const kept: KeptFunction = <Value>(name: string, start: Value): Kept<Value> => {
  const key = `mg.swan.${name}.v1`;
  const found = read<Value>(key);
  const value = signal(found ? found.value : start);
  const saved = signal(found !== null);
  return Object.assign(() => value(), {
    wasSaved: () => saved(),
    set(next: Value): void {
      const text = JSON.stringify(next);
      if (text === JSON.stringify(value())) return;
      value.set(next);
      saved.set(true);
      try {
        localStorage.setItem(key, text);
      } catch {
        // No room left. The value holds until the app closes, which is all that can be done here.
        console.warn(`The setting "${name}" could not be saved.`);
      }
    },
  });
};

/** null when nothing was saved, or when it cannot be read. What is there then stays until the next set(). */
function read<Value>(key: string): { value: Value } | null {
  try {
    const text = localStorage.getItem(key);
    return text === null ? null : { value: JSON.parse(text) as Value };
  } catch {
    return null;
  }
}
