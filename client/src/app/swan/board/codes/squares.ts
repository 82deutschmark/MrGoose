/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The dark and light squares of a scan code, and how they are written as text in block characters: "large" puts two rows
 *          into a line, "small" two rows and two columns into a character. Every code of this folder ends here.
 * SRP/DRY check: Pass - Squares in ScanCodes.swift. Drawing such a text as one picture is kit/block-shapes.ts.
 */

/** Row by row from the top. True is dark. */
export type Squares = readonly (readonly boolean[])[];

const HALVES = [...' ▀▄█'];
const QUARTERS = [...' ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█'];

export function emptySquares(height: number, width = height): boolean[][] {
  return Array.from({ length: height }, () => new Array<boolean>(width).fill(false));
}

/** The highest bit first. */
export function bitsOf(value: number, count: number): boolean[] {
  return Array.from({ length: count }, (_, index) => (value >> (count - 1 - index) & 1) === 1);
}

/** The same code with this many light squares all around, and none before. */
export function framed(rows: Squares, edge: number): Squares {
  const width = rows[0]?.length ?? 0;
  const isUsedColumn = (column: number) => rows.some(row => row[column]);
  const top = rows.findIndex(row => row.includes(true));
  if (top < 0) return rows;
  let bottom = rows.length - 1;
  while (!rows[bottom].includes(true)) bottom--;
  let left = 0, right = width - 1;
  while (!isUsedColumn(left)) left++;
  while (!isUsedColumn(right)) right--;
  const side = new Array<boolean>(edge).fill(false);
  const light = () => emptySquares(edge, right - left + 1 + 2 * edge);
  return [...light(), ...rows.slice(top, bottom + 1).map(row => [...side, ...row.slice(left, right + 1), ...side]), ...light()];
}

/** Two rows to a line of text, one column to a character: square in most fonts of one width. */
export function drawnLarge(rows: Squares): string {
  return lines(rows, 1, (upper, lower, column) => HALVES[bit(upper[column], 1) | bit(lower[column], 2)]);
}

/** Two rows and two columns to a character: half as wide as large. */
export function drawnSmall(rows: Squares): string {
  return lines(rows, 2, (upper, lower, column) =>
    QUARTERS[bit(upper[column], 1) | bit(upper[column + 1], 2) | bit(lower[column], 4) | bit(lower[column + 1], 8)]);
}

/** Beyond the last row and column everything is light. */
function lines(rows: Squares, step: number, character: (upper: readonly boolean[], lower: readonly boolean[], column: number) => string): string {
  const text: string[] = [];
  for (let row = 0; row < rows.length; row += 2) {
    let line = '';
    for (let column = 0; column < rows[row].length; column += step) line += character(rows[row], rows[row + 1] ?? [], column);
    text.push(line);
  }
  return text.join('\n');
}
const bit = (isDark: boolean | undefined, value: number): number => (isDark ? value : 0);
