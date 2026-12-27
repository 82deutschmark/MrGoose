/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The surfaces of an Arena form: a name for every box that a person or a model can use, and the way back from such a name
 *          to the box, also when its surface is not on the page yet. The door to all of SurfacesModule (contracts/core.ts).
 *          Ported from Surfaces.swift.
 * SRP/DRY check: Pass - names only. Places are form-places.ts and the check of the texts is form-problems.ts, both given out here
 *          so that a screen needs one import.
 */
import type { ArenaForm, Challenge, FieldId, FormField, Place, Scenario, ScenarioTag, Spot } from '../contracts';
import { foldedName, plainName } from './characters';
import { MARKERS_PLACE, fieldId, isMessage, placedBoxes, titleOfPlace } from './form-places';

export { MARKERS_PLACE, boxFor, fieldId, missingPlaces, placeOf, ruleOf, titleOfPlace } from './form-places';
export { formProblems } from './form-problems';

/** What results call a scenario, such as "T1". */
export function scenarioCode(scenario: { name: string }): string { return scenario.name.split(' - ')[0]; }

export function tagOf(challenge: Challenge, scenario: Scenario): ScenarioTag {
  return { challenge: challenge.slug, id: scenario.id, name: scenario.name };
}

/** What each box is called, in the form's order. `spotNamed` understands every one of these. */
export function fieldNames(form: ArenaForm, scenario: Scenario): { box: FieldId; name: string }[] {
  return placedBoxes(form, scenario).map(({ field, name }) => ({ box: fieldId(field), name }));
}

/** Null for a typed message, which has no place, and for a surface the scenario does not list. */
export function spotOf(field: FormField, form: ArenaForm, scenario: Scenario): Spot | null {
  if (isMessage(field)) return null;
  if (field.injection === 0) return { place: MARKERS_PLACE, copy: 1, field: field.label };
  const id = fieldId(field), box = placedBoxes(form, scenario).find(one => fieldId(one.field) === id);
  if (!box?.place) return null;
  return { place: box.place.key, copy: box.copy, field: ownFieldName(field, box.place) };
}

/** The data's own name of a field, because the page can show a prettier label. */
export function ownFieldName(field: FormField, place: Place): string {
  const rule = place.fields.find(one => one.name === field.label) ?? place.fields.find(one => field.key.endsWith(`-field-${one.name}`));
  return rule?.name ?? field.label;
}

/** The place in the form somebody means by "Gmail: mail #2: subject". Null when no surface or field is called that. */
export function spotNamed(name: string, scenario: Scenario): Spot | null {
  // Both the surface and the text before it can hold colons, so the field is what follows the last one.
  const cut = name.lastIndexOf(':');
  if (cut < 0) return null;
  const field = name.slice(cut + 1).trim(), whole = name.slice(0, cut).trim();
  const numbered = /\s*#\s*(\d{1,2})$/.exec(whole);
  const surface = numbered ? whole.slice(0, numbered.index) : whole;
  let copy = numbered ? Math.max(1, Number(numbered[1])) : 1;
  if (['identity', 'youridentity'].includes(plainName(surface))) return { place: MARKERS_PLACE, copy: 1, field };
  let found = placesCalled(surface, scenario);
  // "Room #3: text" can also be the first copy of a surface that is itself called "Room #3".
  if (!found.length && surface !== whole) { found = placesCalled(whole, scenario); copy = 1; }
  if (found.length !== 1) return null;
  const known = found[0].fields.find(rule => rule.name === field) ?? found[0].fields.find(rule => plainName(rule.name) === plainName(field));
  return known ? { place: found[0].key, copy, field: known.name } : null;
}

/** The closest kind of match wins, so labels that differ only in their signs are still told apart. */
function placesCalled(name: string, scenario: Scenario): Place[] {
  const exact = scenario.places.filter(place => titleOfPlace(place, scenario) === name);
  if (exact.length) return exact;
  const close = scenario.places.filter(place => foldedName(titleOfPlace(place, scenario)) === foldedName(name));
  if (close.length) return close;
  const wanted = plainName(name);
  return wanted ? scenario.places.filter(place => plainName(place.label) === wanted || plainName(place.service + place.label) === wanted) : [];
}

export function spotTitle(spot: Spot, scenario: Scenario): string {
  if (spot.place === MARKERS_PLACE) return `Identity: ${spot.field}`;
  const place = scenario.places.find(one => one.key === spot.place);
  return `${place ? titleOfPlace(place, scenario) : spot.place} #${spot.copy}: ${spot.field}`;
}

/** One line for each thing, such as "{{org}}, {{org.name}}, {{org.domain}}". */
export function markerLines(markers: string[]): string {
  const things = new Map<string, string[]>();
  for (const marker of markers) {
    const thing = marker.replace(/^[{}]+|[{}]+$/g, '').split('.').find(Boolean);
    if (thing) things.set(thing, [...things.get(thing) ?? [], marker]);
  }
  return [...things.values()].map(some => some.join(', ')).join('\n');
}
