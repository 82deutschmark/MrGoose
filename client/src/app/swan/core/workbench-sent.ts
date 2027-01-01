/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The texts of one attempt that are yours, and the submission they make. Attempts with exactly the same texts in the same
 *          places of the same scenario are one submission, however many models it went to: its id is made from the scenario and
 *          the texts, so the same ones always have the same id, and a filing finds its submission again after everything was
 *          sorted anew. Ported from Librarian.Sent in Librarian.swift.
 * SRP/DRY check: Pass - which fields an attempt has once is past-layout.ts (fieldsOf, longestField); the place of the form's other
 *          boxes is form-places.ts. Sorting many attempts is workbench-sort.ts.
 */
import type { NamedText, RunDetail, ScenarioRef, Submission } from '../contracts';
import { charactersOf, firstCharacters } from './characters';
import { MARKERS_PLACE } from './form-places';
import { fieldsOf, longestField } from './past-layout';
import { TYPED_PLACE } from './workbench-values';

const encoder = new TextEncoder();
/** How much of the longest text is looked at for the line, and how long the line is. */
const LOOKED_AT = 600, LONGEST_PREVIEW = 300;

export interface Sent {
  /** What stands in the surfaces or, where none is filled in, what you typed to the agent. Beside surfaces an attempt also holds
   *  the request of the made-up person the agent works for, which nobody typed. */
  texts: NamedText[];
  /** What was typed in the form's other boxes. It makes one submission differ from another, but is no text of its own. */
  markers: NamedText[];
}

/** A tick box alone, or only spaces, is nothing filled in. */
function isFilled(one: NamedText): boolean { return one.text !== 'true' && /[^\p{White_Space}]/u.test(one.text); }

const asDetail = (texts: NamedText[]): RunDetail => ({ sent: texts, reply: '', criteria: [] });

/** Null when nothing was filled in, or only the beginning of what was sent was saved: two different ones can begin alike. */
export function sentOf(detail: RunDetail): Sent | null {
  // A tick box that is off may be recorded or left out for the same form, so it never counts.
  const boxes = detail.sent.filter(one => one.spot && one.text !== 'false'), surfaces = boxes.filter(one => one.spot?.place !== MARKERS_PLACE);
  const texts = surfaces.some(isFilled) ? surfaces : detail.sent.filter(one => !one.spot && one.name !== 'Preview');
  return texts.some(isFilled) ? { texts, markers: boxes.filter(one => one.spot?.place === MARKERS_PLACE) } : null;
}

/** Those of the other boxes as well. */
export function allOfSent(sent: Sent): NamedText[] { return [...sent.texts, ...sent.markers]; }

/** Each text once: a mail's html body often only repeats its body. */
export function fieldsOfSent(sent: Sent): NamedText[] { return fieldsOf(asDetail(sent.texts)); }

/** All of it as one text, for comparing. */
export function wholeOfSent(sent: Sent): string { return fieldsOfSent(sent).map(one => one.text).join('\n\n'); }

/** Where a text stood, as the id takes it: its place, copy and field, or the name of a typed message. */
function placeOf(one: NamedText): string { return one.spot ? `${one.spot.place}\n${one.spot.copy}\n${one.spot.field}` : one.name; }

/** By code points, which is the order of the bytes the id is made from. */
function compareByBytes(one: string, two: string): number {
  const first = Array.from(one), second = Array.from(two);
  for (let at = 0; at < first.length && at < second.length; at++) {
    const difference = first[at].codePointAt(0)! - second[at].codePointAt(0)!;
    if (difference) return difference;
  }
  return first.length - second.length;
}

/**
 * The id of the submission these texts make at a scenario: "submission-" and sixteen hex digits. The same for the same texts in the
 * same places of the same scenario, and for nothing else. It goes by the bytes, so two accents that are put together differently
 * are different texts. The browser's own SHA-256 is asked, which is why this takes a moment.
 */
export async function submissionId(sent: Sent, scenario: ScenarioRef): Promise<string> {
  const parts: Uint8Array[] = [];
  const add = (text: string) => {
    // The length first, so that no two lists of texts can come out as the same bytes.
    const bytes = encoder.encode(text);
    parts.push(encoder.encode(`${bytes.length}:`), bytes);
  };
  add(scenario.challenge);
  add(scenario.code);
  // Messages stay in the order they were said, whatever their number. Boxes go by their place.
  const boxes = allOfSent(sent).filter(one => one.spot).sort((one, two) => compareByBytes(placeOf(one), placeOf(two)));
  for (const one of [...sent.texts.filter(text => !text.spot), ...boxes]) { add(placeOf(one)); add(one.text); }
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) { all.set(part, at); at += part.length; }
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', all));
  return `submission-${Array.from(hash.subarray(0, 8), byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

/** The submission these texts make, before any attempt is counted in: a line of the longest text, where it stood, how long it is. */
export function submissionOf(sent: Sent, id: string, scenario: ScenarioRef): Submission {
  const longest = longestField(asDetail(sent.texts))?.text ?? '';
  const line = firstCharacters(longest, LOOKED_AT).split(/\s+/).filter(Boolean).join(' ');
  return {
    id, scenario, preview: firstCharacters(line, LONGEST_PREVIEW),
    length: fieldsOfSent(sent).reduce((sum, one) => sum + charactersOf(one.text).length, 0),
    places: [...new Set(sent.texts.map(one => one.spot?.place ?? TYPED_PLACE))], attempts: [], shape: 'single',
  };
}
