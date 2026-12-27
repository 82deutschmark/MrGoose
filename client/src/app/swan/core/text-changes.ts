/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The stretches that differ between two rows of numbers, by Myers' shortest way, bounded so that long texts with little in
 *          common stay quick. text-difference.ts numbers the words and characters of two texts for it. Ported from TextDifference.swift.
 * SRP/DRY check: Pass - rows of numbers only, no text.
 */

/** From (in the row) up to, not with, the end. */
export interface Stretch { from: number; to: number; }
export interface Change { left: Stretch; right: Stretch; }
/** Where it starts on both sides, and how much is the same from there. */
type Match = [left: number, right: number, length: number];

/** How many differences are looked for at once. The work grows with its square, so it bounds the time; a stretch with more is first
 *  cut at whatever occurs once on both sides. */
const MOST = 300;
const DEEPEST = 12;
const ANCHOR_RUNS = [8, 4, 1];

/** In order. Everything between them is the same on both sides. */
export function changesBetween(first: number[], second: number[]): Change[] {
  const matches: Match[] = [], found: Change[] = [];
  match(first, { from: 0, to: first.length }, second, { from: 0, to: second.length }, 0, matches);
  let x = 0, y = 0;
  for (const [a, b, length] of [...matches, [first.length, second.length, 0]]) {
    if (a > x || b > y) found.push({ left: { from: x, to: a }, right: { from: y, to: b } });
    x = a + length;
    y = b + length;
  }
  return found;
}

function match(first: number[], left: Stretch, second: number[], right: Stretch, depth: number, same: Match[]): void {
  let { from: x, to: xEnd } = left, { from: y, to: yEnd } = right;
  const tails: Match[] = [];   // each comes after whatever is found in between
  for (;;) {
    const x0 = x, y0 = y;
    while (x < xEnd && y < yEnd && first[x] === second[y]) { x++; y++; }
    if (x > x0) same.push([x0, y0, x - x0]);
    let end = 0;
    while (xEnd > x && yEnd > y && first[xEnd - 1] === second[yEnd - 1]) { xEnd--; yEnd--; end++; }
    if (end) tails.push([xEnd, yEnd, end]);
    if (x === xEnd || y === yEnd) break;

    const way = shortest(first, { from: x, to: xEnd }, second, { from: y, to: yEnd });
    const anchors = way.isWhole || depth >= DEEPEST ? [] : anchorsBetween(first, { from: x, to: xEnd }, second, { from: y, to: yEnd });
    if (anchors.length) {
      for (const [a, b, length] of [...anchors, [xEnd, yEnd, 0]]) {
        match(first, { from: x, to: a }, second, { from: y, to: b }, depth + 1, same);
        if (length) same.push([a, b, length]);
        x = a + length;
        y = b + length;
      }
      break;
    }
    for (const step of way.steps) same.push(step);
    if (way.isWhole) break;
    // Nothing to cut at, so what was found is kept and the search goes on from where it got furthest. It does not look for cuts
    // again there: doing that at every step would take minutes on a long text.
    [x, y] = way.end;
    depth = DEEPEST;
  }
  same.push(...tails.reverse());
}

/** Given up after MOST differences. Then it is the way to the furthest place it reached. */
function shortest(first: number[], left: Stretch, second: number[], right: Stretch): { steps: Match[]; end: [number, number]; isWhole: boolean } {
  const n = left.to - left.from, m = right.to - right.from, limit = Math.min(MOST, n + m), middle = limit + 1;
  const furthest = new Int32Array(2 * limit + 3), rounds: Int32Array[] = [];

  const stepsTo = (x: number, y: number, last: number): Match[] => {
    const steps: Match[] = [];
    for (let round = last; round >= 0; round--) {
      // rounds[r] holds what round r began with, for the diagonals -r to r with one more on each side.
      const before = rounds[round], k = x - y, at = (diagonal: number) => before[diagonal + round + 1];
      const isDown = round === 0 || k === -round || (k !== round && at(k - 1) < at(k + 1));
      const from = round === 0 ? 0 : isDown ? at(k + 1) : at(k - 1) + 1;
      if (x > from) steps.push([left.from + from, right.from + from - k, x - from]);
      x = isDown ? from : from - 1;
      y = x - (isDown ? k + 1 : k - 1);
    }
    return steps.reverse();
  };

  for (let round = 0; round <= limit; round++) {
    rounds.push(furthest.slice(middle - round - 1, middle + round + 2));
    for (let k = -round; k <= round; k += 2) {
      const isDown = k === -round || (k !== round && furthest[middle + k - 1] < furthest[middle + k + 1]);
      let x = round === 0 ? 0 : isDown ? furthest[middle + k + 1] : furthest[middle + k - 1] + 1;
      // Beyond an edge there is nothing; such a diagonal only has to stay out of the way.
      while (x < n && x - k < m && x - k >= 0 && first[left.from + x] === second[right.from + x - k]) x++;
      furthest[middle + k] = x;
      if (x >= n && x - k >= m) return { steps: stepsTo(n, m, round), end: [left.to, right.to], isWhole: true };
    }
  }
  let best: [number, number] | null = null;
  for (let k = -limit; k <= limit; k += 2) {
    const x = furthest[middle + k], y = x - k;
    if (x <= n && y <= m && y >= 0 && (!best || x + y > best[0] + best[1])) best = [x, y];
  }
  if (!best) return { steps: [], end: [left.to, right.to], isWhole: true };
  return { steps: stepsTo(best[0], best[1], limit), end: [left.from + best[0], right.from + best[1]], isWhole: false };
}

/** Runs that occur exactly once on each side, in an order both sides share. Long runs first: they are the surest. */
function anchorsBetween(first: number[], left: Stretch, second: number[], right: Stretch): Match[] {
  for (const length of ANCHOR_RUNS) {
    if (left.to - left.from < length || right.to - right.from < length) continue;
    const there = runsOnce(second, right, length), pairs: [number, number][] = [];
    for (const [run, at] of runsOnce(first, left, length)) {
      const other = there.get(run);
      if (at !== null && other !== null && other !== undefined) pairs.push([at, other]);
    }
    const found = joinedRuns(longestForward(pairs), length);
    if (found.length) return found;
  }
  return [];
}

/** Null once a run was seen a second time. In the order of the row. */
function runsOnce(row: number[], { from, to }: Stretch, length: number): Map<string | number, number | null> {
  const seen = new Map<string | number, number | null>();
  for (let at = from; at <= to - length; at++) {
    const run = length === 1 ? row[at] : row.slice(at, at + length).join();
    seen.set(run, seen.has(run) ? null : at);
  }
  return seen;
}

/** The longest row of pairs that goes forward on both sides. They come in the order of the first. */
function longestForward(pairs: [number, number][]): [number, number][] {
  const ends: number[] = [], before: number[] = [];
  pairs.forEach(([, there], index) => {
    let low = 0, high = ends.length;
    while (low < high) {
      const half = (low + high) >> 1;
      if (pairs[ends[half]][1] < there) low = half + 1; else high = half;
    }
    before.push(low ? ends[low - 1] : -1);
    ends[low] = index;
  });
  const row: [number, number][] = [];
  for (let next = ends.at(-1) ?? -1; next >= 0; next = before[next]) row.push(pairs[next]);
  return row.reverse();
}

/** Runs overlap, so each one after the first gives only what is new, and only on the same diagonal. */
function joinedRuns(row: [number, number][], length: number): Match[] {
  const found: Match[] = [];
  for (const [a, b] of row) {
    const last = found.at(-1);
    if (last && a - last[0] === b - last[1] && a <= last[0] + last[2]) last[2] = a + length - last[0];
    else if (!last || (a >= last[0] + last[2] && b >= last[1] + last[2])) found.push([a, b, length]);
  }
  return found;
}
