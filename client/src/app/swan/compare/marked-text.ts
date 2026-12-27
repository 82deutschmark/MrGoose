/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One side's text of a compared box in stretches to draw: as it is, changed, or folded because it is the same in both.
 * SRP/DRY check: Pass - BoxCard.marked in CompareView.swift. Folding is core/text-difference.ts.
 */
import { foldSame } from '../core/text-difference';
import type { ComparedBox } from './comparison';

export interface Stretch { text: string; kind: 'plain' | 'changed' | 'fold'; }

/** How much of the same text stays on either side of a change. */
const AROUND = 160;

/** Where everything is different, or the other side has nothing, marks would only make it hard to read. */
export function stretchesOf(box: ComparedBox, side: 'left' | 'right', isWhole: boolean): Stretch[] {
  const { pieces, isThorough } = box.difference, isPlain = isThorough || box.first === null || box.second === null;
  return pieces.flatMap((piece, at): Stretch[] => {
    if (piece.kind === side) return [{ text: piece.shown, kind: isPlain ? 'plain' : 'changed' }];
    if (piece.kind !== 'same') return [];
    const folded = isWhole ? null : foldSame(piece.text, at === 0 ? 0 : AROUND, at === pieces.length - 1 ? 0 : AROUND);
    if (!folded) return [{ text: piece.text, kind: 'plain' }];
    return [{ text: folded.start, kind: 'plain' }, { text: ` … ${folded.left} characters the same … `, kind: 'fold' }, { text: folded.end, kind: 'plain' }];
  });
}
