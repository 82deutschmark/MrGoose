/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: How big the names on the board are, and how many cells of its line each one takes: rows of equal cells beside a gutter
 *          with the group's name, where one long name can have two cells. Only sums, so resizing the window measures nothing.
 * SRP/DRY check: Pass - BoardSize and BoardLayout in TransformBoard.swift, without the page.
 */
export type SizeChoice = 'automatic' | 'small' | 'large';
export const SIZE_CHOICES: readonly { id: SizeChoice; label: string }[] = [{ id: 'automatic', label: 'Automatic' }, { id: 'small', label: 'Small' }, { id: 'large', label: 'Large' }];

/** `row`: a key and the gap under it. `column`: the least a cell is wide. */
export interface BoardSize { text: number; row: number; column: number; gutter: number; }
const SMALL: BoardSize = { text: 11, row: 19, column: 95, gutter: 114 };
const LARGE: BoardSize = { text: 12, row: 21, column: 104, gutter: 124 };
/** Between two keys, both ways. */
export const KEY_GAP = 2;
/** From the top of a group, where its line is, to its names. */
export const LINE_GAP = 3;

/** Automatic goes by the room the whole screen has. */
export function sizeFor(choice: SizeChoice, { width, height }: { width: number; height: number }): BoardSize {
  const isLarge = choice === 'large' || (choice === 'automatic' && width >= 1600 && height >= 900);
  return isLarge ? LARGE : SMALL;
}

export interface BoardPlan {
  columns: number;
  /** The cells of each name, by group. */
  spans: number[][];
  height: number;
}

/** `widths`: how wide each name wants to be, by group. A name that does not fit in what is left of a line starts the next one. */
export function planBoard(widths: readonly (readonly number[])[], width: number, size: BoardSize): BoardPlan {
  const room = Math.max(width - size.gutter, size.column), columns = Math.max(Math.floor(room / size.column), 1), cell = room / columns;
  let height = 0;
  const spans = widths.map(group => {
    let lines = 1, column = 0;
    const cells = group.map(wanted => {
      const span = Math.min(Math.max(Math.ceil((wanted + KEY_GAP) / cell), 1), columns);
      if (column + span > columns) { lines++; column = 0; }
      column += span;
      return span;
    });
    height += LINE_GAP + lines * size.row;
    return cells;
  });
  return { columns, spans, height };
}
