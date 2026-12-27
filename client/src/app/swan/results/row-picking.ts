/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Which rows of the list of attempts are picked after a click or an arrow key, with Ctrl and Shift as in a file manager. The
 *          one shown in full stays the one first picked, as long as it is still among them.
 * SRP/DRY check: Pass - plain functions; drawing is run-table.component.ts.
 */

/** `shown`: the row in full. `from`: where a Shift click counts from. */
export interface Picked { rows: ReadonlySet<string>; shown: string | null; from: string | null; }

/** `selected` comes from outside. Once another one is picked elsewhere, for example by Get Result, the others no longer count. */
export function pickedNow(picked: Picked, selected: string | null): Picked {
  if (selected !== null && picked.rows.has(selected)) return { ...picked, shown: selected };
  return { rows: new Set(selected === null ? [] : [selected]), shown: selected, from: selected };
}

export function pickRow(before: Picked, id: string, ids: string[], keys: { ctrl: boolean; shift: boolean }): Picked {
  if (keys.shift && before.from !== null && ids.includes(before.from)) {
    const [one, other] = [ids.indexOf(before.from), ids.indexOf(id)];
    return settled(new Set(ids.slice(Math.min(one, other), Math.max(one, other) + 1)), before.shown, before.from);
  }
  if (!keys.ctrl) return { rows: new Set([id]), shown: id, from: id };
  const rows = new Set(before.rows);
  if (!rows.delete(id)) rows.add(id);
  return settled(rows, before.shown, id);
}

function settled(rows: Set<string>, shown: string | null, from: string): Picked {
  const [first = null] = rows;
  return { rows, shown: shown !== null && rows.has(shown) ? shown : first, from };
}
