/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What differs between two texts, exactly: first by words, then by characters inside a word that changed. Two accents that
 *          look the same but are put together differently count as different, and so do characters nobody can see. `difference` is
 *          the TextDifferenceModule of core.ts; `compareTexts` has more, for Compare. Ported from TextDifference.swift.
 * SRP/DRY check: Pass - the only text comparison of the Swan layout. The search is text-changes.ts, splitting text-units.ts, names
 *          text-difference-names.ts.
 */
import { charactersOf, firstCharacters, utf8Length } from './characters';
import { type Stretch, changesBetween } from './text-changes';
import { withNames } from './text-difference-names';
import { TextUnits, withoutUnseen } from './text-units';

export interface DifferencePiece {
  /** `left` is only in the first text, `right` only in the second. */
  kind: 'same' | 'left' | 'right';
  /** Exactly as it stands in the text. */
  text: string;
  /** The same for reading: what cannot be seen, or looks like what it was changed from, is followed by its name. */
  shown: string;
}

export interface TextComparison {
  /** In reading order. */
  pieces: DifferencePiece[];
  /** Places where something changed. Text replaced by other text is one place. */
  count: number;
  /** Such as "3 changes" or "only the line endings differ". Empty when there is no difference. */
  summary: string;
  /** So little is the same that marking every word would only hide the texts. All of the first is then `left`, all of the second `right`. */
  isThorough: boolean;
}

interface Piece { kind: DifferencePiece['kind']; text: string; }
interface Gap { left: Stretch; right: Stretch; }

/** Shorter texts that are all different are simply one change. */
const LEAST_THOROUGH = 80;
/** What is the same is only folded when that hides more than this. */
const LEAST_FOLDED = 80;

export function difference(left: string, right: string): { kind: 'same' | 'left' | 'right'; text: string }[] {
  return compareTexts(left, right).pieces.map(({ kind, text }) => ({ kind, text }));
}

export function compareTexts(first: string, second: string): TextComparison {
  if (first === second) return { pieces: first ? [{ kind: 'same', text: first, shown: first }] : [], count: 0, summary: '', isThorough: false };
  const found = byWords(new TextUnits(first), new TextUnits(second)), hard = hardToSee(first, second);
  const same = found.reduce((sum, piece) => sum + (piece.kind === 'same' ? utf8Length(piece.text) : 0), 0);
  const [one, other] = [utf8Length(first), utf8Length(second)];
  const isThorough = hard === null && Math.min(one, other) > LEAST_THOROUGH && same * 4 < Math.max(one, other);
  const pieces = named(isThorough ? [{ kind: 'left', text: first }, { kind: 'right', text: second }] : found);
  const count = pieces.filter((piece, at) => piece.kind !== 'same' && (at === 0 || pieces[at - 1].kind === 'same')).length;
  return { pieces, count, isThorough, summary: hard ?? (isThorough ? 'different throughout' : count === 1 ? '1 change' : `${count} changes`) };
}

/** The three kinds of difference that are hard to see. Null for any other. */
function hardToSee(first: string, second: string): string | null {
  const [one, other] = [first, second].map(text => text.replace(/\r\n?/g, '\n'));
  if (one === other) return 'only the line endings differ';
  if (withoutUnseen(one) === withoutUnseen(other)) return 'only characters that cannot be seen differ';
  return first.normalize('NFC') === second.normalize('NFC') ? 'only the way accented letters are put together differs' : null;
}

// ── For a model or a note ──

/**
 * The changes with a little of what stands around them, the first text's words in [- -] and the second's in {+ +}. `around` is how
 * much of the same text is kept beside a change. `longest` cuts one changed piece short.
 */
export function markedChanges({ pieces }: TextComparison, around = 60, longest = Infinity): string {
  return pieces.map(({ kind, shown }, at) => {
    if (kind === 'left') return `[-${cutShort(shown, longest)}-]`;
    if (kind === 'right') return `{+${cutShort(shown, longest)}+}`;
    const folded = foldSame(shown, at === 0 ? 0 : around, at === pieces.length - 1 ? 0 : around);
    return folded ? `${folded.start} […${folded.left} characters the same…] ${folded.end}` : shown;
  }).join('');
}

export function cutShort(text: string, longest: number): string {
  if (text.length <= longest) return text;
  const left = charactersOf(text).length - longest;
  return left > 0 ? `${firstCharacters(text, longest)} […${left} more characters…]` : text;
}

/** The two ends of a long text that is the same in both. Null when it is short enough to be left whole. */
export function foldSame(text: string, before: number, after: number): { start: string; left: number; end: string } | null {
  if (text.length - before - after <= LEAST_FOLDED) return null;
  const characters = charactersOf(text), left = characters.length - before - after;
  return left > LEAST_FOLDED ? { start: characters.slice(0, before).join(''), left, end: characters.slice(characters.length - after).join('') } : null;
}

// ── Comparing ──

function named(pieces: Piece[]): DifferencePiece[] {
  return pieces.map((piece, at) => {
    if (piece.kind === 'same') return { ...piece, shown: piece.text };
    const other = piece.kind === 'left' ? pieces[at + 1] : pieces[at - 1];
    return { ...piece, shown: withNames(piece.text, other && other.kind !== 'same' ? other.text : null) };
  });
}

function byWords(one: TextUnits, two: TextUnits): Piece[] {
  const [first, second] = numbered(one, one.words, two, two.words);
  // Inside each changed stretch by character, where enough of it is left to recognise.
  const finer = changesBetween(first, second).flatMap(({ left, right }): (Gap & { isWhole: boolean })[] => {
    const words: Gap = { left: { from: one.words[left.from], to: one.words[left.to] }, right: { from: two.words[right.from], to: two.words[right.to] } };
    return byCharacters(one, two, words)?.map(gap => ({ ...gap, isWhole: false })) ?? [{ ...words, isWhole: true }];
  });
  // Two words replaced one after the other, with only a space between them that stayed, read better as one change.
  const gaps: Gap[] = [];
  finer.forEach((gap, index) => {
    const last = gaps.at(-1);
    if (last && gap.isWhole && finer[index - 1].isWhole && isReplaced(last) && isReplaced(gap)
      && gap.left.from - last.left.to === 1 && one.between(last.left.to, gap.left.from) === ' ') {
      gaps[gaps.length - 1] = { left: { from: last.left.from, to: gap.left.to }, right: { from: last.right.from, to: gap.right.to } };
    } else gaps.push(gap);
  });

  const pieces: Piece[] = [];
  const add = (kind: Piece['kind'], text: string) => {
    const last = pieces.at(-1);
    if (text && last?.kind === kind) last.text += text; else if (text) pieces.push({ kind, text });
  };
  let at = 0;
  for (const { left, right } of gaps) {
    add('same', one.between(at, left.from));
    add('left', one.between(left.from, left.to));
    add('right', two.between(right.from, right.to));
    at = left.to;
  }
  add('same', one.between(at, one.length));
  return pieces;
}

function sizeOf({ from, to }: Stretch): number { return to - from; }
function isReplaced({ left, right }: Gap): boolean { return sizeOf(left) > 0 && sizeOf(right) > 0; }

/** Null when less than half of the longer side is still there: then whole words read better than scattered letters. */
function byCharacters(one: TextUnits, two: TextUnits, gap: Gap): Gap[] | null {
  const { left, right } = gap;
  if (!isReplaced(gap) || (sizeOf(left) === 1 && sizeOf(right) === 1)) return null;
  const everyUnit = ({ from, to }: Stretch) => Array.from({ length: to - from + 1 }, (_, at) => from + at);
  const [first, second] = numbered(one, everyUnit(left), two, everyUnit(right));
  const inside = changesBetween(first, second), kept = sizeOf(left) - inside.reduce((sum, change) => sum + sizeOf(change.left), 0);
  if (kept * 2 < Math.max(sizeOf(left), sizeOf(right))) return null;
  const moved = ({ from, to }: Stretch, by: number) => ({ from: from + by, to: to + by });
  return inside.map(change => ({ left: moved(change.left, left.from), right: moved(change.right, right.from) }));
}

/** Both sides as numbers, the same number for the same text, so that comparing two parts is quick. */
function numbered(one: TextUnits, first: number[], two: TextUnits, second: number[]): [number[], number[]] {
  const numbers = new Map<string, number>();
  const number = (units: TextUnits, bounds: number[]) => bounds.slice(1).map((end, at) => {
    const text = units.between(bounds[at], end), known = numbers.get(text) ?? numbers.size;
    numbers.set(text, known);
    return known;
  });
  return [number(one, first), number(two, second)];
}
