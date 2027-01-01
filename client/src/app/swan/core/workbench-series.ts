/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Tells the shape of your submissions at one scenario: one text to many models (a shotgun), a series of texts that each
 *          grew out of the one before (a grind), or a single one. A series keeps its id as it grows.
 *          Ported from LibrarianSeries in LibrarianSeries.swift.
 * SRP/DRY check: Pass - values only. The sketches two texts are compared by are workbench-sketch.ts; reading the texts and keeping
 *          the result is workbench-sort.ts.
 */
import type { Submission } from '../contracts';
import { compareExactly } from './characters';
import { type TextSketch, likeness } from './workbench-sketch';
import { timeOf } from './workbench-values';

/** A text to this many models is a shotgun. */
export const SHOTGUN_MODELS = 5;
/** This many submissions make a series. */
export const LEAST_SERIES = 3;
/** From here on two texts are much alike: at least half of what stands in either stands in both. */
export const MUCH_ALIKE = 0.5;

/** Names that stand for no model, so they never count towards a shotgun. */
const NO_MODEL = ['', 'Unknown model'];

/**
 * The submissions of one scenario with their shape and series. `models` has the model of each attempt, as far as known. One without
 * a sketch, because its text is nowhere to be found any more, stays as it is.
 *
 * "The one before" is the earlier one a submission is most like, and not simply the last one sent: people work on two ideas in
 * turn. Whoever is in a series stays in it, so the series keeps its id also when older attempts turn up later.
 */
export function arranged(submissions: readonly Submission[], sketches: ReadonlyMap<string, TextSketch>, models: ReadonlyMap<string, string>): Submission[] {
  const all = [...submissions].sort((one, two) => (timeOf(one.first) ?? -Infinity) - (timeOf(two.first) ?? -Infinity) || compareExactly(one.id, two.id));
  const sketch = all.map(one => sketches.get(one.id));
  // Each belongs to a group, which is named after a member's place. Those of one series are together from the start.
  const group = all.map((_, at) => at), known = new Map<string, number>();
  all.forEach((one, at) => {
    if (one.series === undefined) return;
    group[at] = known.get(one.series) ?? at;
    known.set(one.series, group[at]);
  });
  all.forEach((one, at) => {
    const mine = sketch[at];
    if (one.series !== undefined || !mine) return;
    const closest = (places: number[]): number | null => {
      let best: { at: number; likeness: number } | null = null;
      for (const place of places) {
        const other = sketch[place];
        if (!other) continue;
        const like = likeness(mine, other);
        if (like >= MUCH_ALIKE && like >= (best?.likeness ?? 0)) best = { at: place, likeness: like };   // the later of two as like
      }
      return best?.at ?? null;
    };
    const before = all.slice(0, at).map((_, place) => place);
    // One that was sent before a series began, and is only read now, still belongs to it.
    const inSeries = all.map((_, place) => place).filter(place => place > at && all[place].series !== undefined);
    const other = closest(before) ?? closest(inSeries);
    if (other !== null) group[at] = group[other];
  });

  const members = new Map<number, number[]>();
  group.forEach((name, at) => members.set(name, [...(members.get(name) ?? []), at]));
  const result = [...all];
  for (const some of members.values()) {
    const series = some.map(at => all[at].series).find(one => one !== undefined)
      ?? (some.length >= LEAST_SERIES ? `series-${all[some[0]].id.split('-').filter(Boolean).at(-1) ?? ''}` : undefined);
    for (const at of some) {
      const sentTo = new Set(all[at].attempts.flatMap(attempt => models.get(attempt) ?? []).filter(model => !NO_MODEL.includes(model)));
      const { series: _old, ...rest } = all[at];
      result[at] = {
        ...rest, ...(series === undefined ? {} : { series }),
        // Once a shotgun, always one: the results that showed it may be out of reach today.
        shape: sentTo.size >= SHOTGUN_MODELS || all[at].shape === 'shotgun' ? 'shotgun' : series !== undefined ? 'grind' : 'single',
      };
    }
  }
  return result;
}
