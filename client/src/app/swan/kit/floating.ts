/*
 * Author: Claude Opus 5.6; the corner of a box by Claude Mythos 5.2
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: Where something that lies over the page goes: under its button, beside a menu row, at the pointer or in the corner of
 *          a text box, and always whole inside the window. Used by the popover, the menus and the find bar.
 * SRP/DRY check: Pass - only the arithmetic; showing and closing belong to the two components.
 */

export interface Box { left: number; top: number; right: number; bottom: number; }
export interface Size { width: number; height: number; }
/** Between it and the edge of the window. */
const EDGE = 6;

const inside = (start: number, length: number, room: number): number => Math.max(EDGE, Math.min(start, room - EDGE - length));

/** Under the anchor, left edges in line. Above it when there is more room there and it does not fit below. */
export function placeUnder(anchor: Box, size: Size, room: Size, gap = 4): { left: number; top: number } {
  const below = anchor.bottom + gap;
  const above = anchor.top - gap - size.height;
  const fitsBelow = below + size.height <= room.height - EDGE;
  const top = fitsBelow || room.height - anchor.bottom >= anchor.top ? below : above;
  return { left: inside(anchor.left, size.width, room.width), top: inside(top, size.height, room.height) };
}

/** At the right of the anchor, tops in line, or at its left when the right side is too narrow. */
export function placeBeside(anchor: Box, size: Size, room: Size): { left: number; top: number } {
  const right = anchor.right - 2;
  const left = right + size.width <= room.width - EDGE ? right : anchor.left + 2 - size.width;
  return { left: inside(left, size.width, room.width), top: inside(anchor.top - 5, size.height, room.height) };
}

/** In the top right corner of a box, a little inside it and clear of its scroll bar. A box too low to lose that much of its
 *  text gets it underneath, right edges in line, or above when there is no room below. */
export function placeInCorner(box: Box, size: Size, room: Size, gap = 4): { left: number; top: number } {
  const isLow = box.bottom - box.top < 3 * size.height;
  // Named one by one: what a page measures keeps its sides where a spread does not find them.
  if (isLow) return placeUnder({ left: box.right - size.width, top: box.top, right: box.right, bottom: box.bottom }, size, room, gap);
  return { left: inside(box.right - size.width - gap - 14, size.width, room.width), top: inside(box.top + gap, size.height, room.height) };
}

export const windowSize = (): Size => ({ width: window.innerWidth, height: window.innerHeight });
