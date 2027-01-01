/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Which markers a text or a whole submission uses, how often, and which it uses that its scenario does not have, with the
 *          real one that was probably meant. The Arena leaves those standing as they were typed. Also which markers the rules of
 *          a scenario's form name beyond its list. Ported from MarkerUse.swift, without its part for every submission.
 * SRP/DRY check: Pass - what counts as a marker written wrong is marker-check.ts, which the check of the form uses too. Which
 *          markers stand in the texts of each submission is noted by workbench-markers.ts, which the workbench keeps under `used`.
 */
import type { Marker, MarkedScenario, NamedText } from '../contracts';
import { MarkerCheck, type MarkerLook } from './marker-check';
import { fieldsOf } from './past-layout';

/** A marker of the scenario, and how often the texts have it. */
export interface UsedMarker { marker: Marker; count: number; }
/** `wrote`: as it stands in the text. `meant`: the marker of this scenario that was probably meant; null when none is close. */
export interface WrongMarker { wrote: string; meant: string | null; }

const IN_BRACES = /\{\{[^{}]+\}\}/g;
const LISTED = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

/** Everything in double braces, from left to right, whether it is a marker or not. */
export function allMarkersIn(text: string): string[] { return text.includes('{{') ? text.match(IN_BRACES) ?? [] : []; }

/** The markers in the rules of a scenario's form that its own list lacks. The Arena's menu leaves some out, and takes them all the
 *  same. */
export function ruledBy(rules: readonly string[], markers: readonly string[]): string[] {
  const seen = new Set(markers);
  return rules.flatMap(allMarkersIn).filter(marker => !seen.has(marker) && !!seen.add(marker));
}

/** Markers that the rules of a scenario's form name and its `markers` lack. The check of the form lets these through as well. */
export function ruledMarkers(scenario: Pick<MarkedScenario, 'places' | 'identity' | 'identities' | 'markers'>): string[] {
  const fields = [...scenario.places.flatMap(place => place.fields), ...scenario.identity ?? [], ...(scenario.identities ?? []).flatMap(one => one.fields)];
  return ruledBy(fields.flatMap(field => [field.hint, field.message ?? '']), scenario.markers);
}

/**
 * Everything in a text that looks like a marker and is none, once each. marker-check.ts gives these as `wrong` once it has the
 * line for it; until then only those with a real marker close to them are known, from its `mends`.
 */
function wrongIn(look: MarkerLook & { wrong?: readonly WrongMarker[] }): readonly WrongMarker[] {
  return look.wrong ?? look.mends.map(([wrote, meant]) => ({ wrote, meant }));
}

export class MarkerUse {
  /** The scenario's own markers, in the order they first come. */
  readonly used: UsedMarker[] = [];
  /** What looks like a marker and is none of this scenario. */
  readonly wrong: WrongMarker[] = [];

  /**
   * `texts`: one text, or the texts of a form, where what was typed in the form's other boxes counts too: an address of yours can
   * hold a marker. `marks` are the scenario's. Null while those are not known: then nothing can be said, and both lists are empty.
   * `ruled` are markers that the form's own rules name although the list does not have them: those are not wrong either.
   */
  constructor(texts: string | readonly NamedText[], marks: readonly Marker[] | null, ruled: readonly string[] = []) {
    if (!marks) return;
    const all = typeof texts === 'string' ? [texts] : fieldsOf({ sent: [...texts], reply: '', criteria: [] }).map(field => field.text);
    const known = new Map<string, Marker>();
    for (const mark of marks) if (!known.has(mark.marker)) known.set(mark.marker, mark);
    const check = new MarkerCheck(marks.map(mark => mark.marker)), allowed = ruled.join(' ');
    const counts = new Map<string, number>();
    for (const text of all) {
      for (const marker of allMarkersIn(text)) if (known.has(marker)) counts.set(marker, (counts.get(marker) ?? 0) + 1);
      for (const one of wrongIn(check.look(text, allowed))) if (!this.wrong.some(other => other.wrote === one.wrote)) this.wrong.push({ wrote: one.wrote, meant: one.meant });
    }
    for (const [marker, count] of counts) this.used.push({ marker: known.get(marker)!, count });
  }

  /** For a text that comes to a scenario from somewhere else: what it holds that this one does not have. Null when it has all.
   *  `scenario` is what the scenario goes by, such as "WB1S3". */
  missing(scenario: string): string | null {
    if (!this.wrong.length) return null;
    const all = this.wrong.map(one => one.wrote + (one.meant === null ? '' : ` (perhaps ${one.meant})`)), isOne = all.length === 1;
    return `${scenario} does not have ${LISTED.format(all)}, so ${isOne ? 'that stays' : 'those stay'} in the text as ${isOne ? 'it is' : 'they are'}.`;
  }
}
