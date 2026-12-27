/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Tells whether a text is a code drawn in block characters, and turns one into a single SVG path. Drawn as letters they
 *          leave thin gaps between lines, and then no scanner reads the code.
 * SRP/DRY check: Pass - SolidBlocks and the test in fitCode, ExactTextView.swift. Plain functions, no Angular.
 */

/** Left, top, width and height of what each character covers, as shares of its place. */
type Shape = readonly [number, number, number, number];
const TOP: Shape = [0, 0, 1, .5], BOTTOM: Shape = [0, .5, 1, .5], LEFT: Shape = [0, 0, .5, 1], RIGHT: Shape = [.5, 0, .5, 1];
const TOP_LEFT: Shape = [0, 0, .5, .5], TOP_RIGHT: Shape = [.5, 0, .5, .5], BOTTOM_LEFT: Shape = [0, .5, .5, .5], BOTTOM_RIGHT: Shape = [.5, .5, .5, .5];
const SHAPES: Record<string, readonly Shape[]> = {
  '\u2580': [TOP], '\u2584': [BOTTOM], '\u2588': [[0, 0, 1, 1]], '\u258C': [LEFT], '\u2590': [RIGHT],
  '\u2596': [BOTTOM_LEFT], '\u2597': [BOTTOM_RIGHT], '\u2598': [TOP_LEFT], '\u2599': [LEFT, BOTTOM_RIGHT], '\u259A': [TOP_LEFT, BOTTOM_RIGHT],
  '\u259B': [TOP, BOTTOM_LEFT], '\u259C': [TOP, BOTTOM_RIGHT], '\u259D': [TOP_RIGHT], '\u259E': [TOP_RIGHT, BOTTOM_LEFT], '\u259F': [BOTTOM, TOP_RIGHT],
};

const ONLY_BLOCKS = /^[ \n\u2580\u2584\u2588\u258C\u2590\u2596-\u259F]*$/;

/** True when the whole text is one code: only block characters, spaces and line feeds, with a full block among them. */
export const isBlockCode = (text: string): boolean => text.includes('\u2588') && ONLY_BLOCKS.test(text);

export interface BlockDrawing { columns: number; rows: number; /** in cells 1 wide and 2 tall */ path: string; }

export function drawBlocks(text: string): BlockDrawing {
  const lines = text.split('\n');
  const parts: string[] = [];
  lines.forEach((line, row) => {
    [...line].forEach((character, column) => {
      for (const [x, y, width, height] of SHAPES[character] ?? []) {
        parts.push(`M${column + x} ${(row + y) * 2}h${width}v${height * 2}h${-width}z`);
      }
    });
  });
  return { columns: Math.max(...lines.map(line => line.length)), rows: lines.length, path: parts.join('') };
}
