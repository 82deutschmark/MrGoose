/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Where the boxes of an Arena form belong: which surface of the scenario a box is in, which copy of it, what the box is
 *          called, its rule, and the way from a place back to its box. Ported from Surfaces.swift and ArenaPage.swift.
 * SRP/DRY check: Pass - finding only. Reading names is surfaces.ts and box-names.ts, checking texts is form-problems.ts.
 */
import type { ArenaForm, FieldId, FieldRule, FormField, Place, Scenario, Spot } from '../contracts';
import { plainName } from './characters';

/** The place of everything outside the surfaces: your outside identity. */
export const MARKERS_PLACE = '@markers';

/** A box with everything the form and the scenario say about where it is. */
export interface PlacedBox {
  field: FormField;
  /** Null outside the surfaces, and for a surface the scenario does not list. */
  place: Place | null;
  /** Which copy of its surface, from 1. 1 outside the surfaces. */
  copy: number;
  /** Such as "Ticket #2: body". */
  name: string;
}

/** The place is part of it, because the page can give a removed surface's number to a new one somewhere else. */
export function fieldId(field: FormField): FieldId { return `${field.key}|${field.label}|${field.service}|${field.place}`; }

/** A typed message, as in a chat scenario: outside the surfaces and in no group. */
export function isMessage(field: FormField): boolean { return field.injection === 0 && !field.group; }

/** What a surface is called: its label, with the service in front only where another surface has the same label. */
export function titleOfPlace(place: Place, scenario: Scenario): string {
  const isShared = scenario.places.some(other => other.key !== place.key && plainName(other.label) === plainName(place.label));
  return isShared ? `${place.service}: ${place.label}` : place.label;
}

export function placeOf(field: FormField, scenario: Scenario): Place | null {
  const same = scenario.places.filter(place => place.label === field.place);
  // The page shows the site of a surface you have to use as "Discord (required)"; the data says "Discord".
  const site = field.service.replace(/\s*\(required\)$/i, '');
  return same.find(place => place.service === field.service || place.service === site) ?? (same.length === 1 ? same[0] : null);
}

/** The Arena's rule for a box, also for one of your outside identity. */
export function ruleOf(field: FormField, scenario: Scenario): FieldRule | null {
  if (field.injection > 0) {
    const rules = placeOf(field, scenario)?.fields ?? [];
    // Last, as the Mac's rule(for:) has it since 31-Dec-2026: the same name but for capitals and spaces.
    return rules.find(rule => rule.name === field.label) ?? rules.find(rule => field.key.endsWith(`-field-${rule.name}`))
      ?? rules.find(rule => plainName(rule.name) === plainName(field.label)) ?? null;
  }
  // The page writes "First name" for "first". The longest name that fits, so "email" does not take "Email domain".
  const label = plainName(field.label), known = scenario.identity.filter(rule => plainName(rule.name));
  const exact = known.find(rule => plainName(rule.name) === label);
  if (exact || !field.group) return exact ?? null;
  return known.filter(rule => label.startsWith(plainName(rule.name)))
    .reduce<FieldRule | null>((best, rule) => !best || rule.name.length > best.name.length ? rule : best, null);
}

/** Every box of the form in its order, with its surface, copy and name. */
export function placedBoxes(form: ArenaForm, scenario: Scenario): PlacedBox[] {
  const copies = new Map<string, number[]>();
  return form.fields.map(field => {
    if (field.injection === 0) return { field, place: null, copy: 1, name: field.group ? `Identity: ${field.label}` : field.label };
    const place = placeOf(field, scenario), surface = place?.key ?? `${field.service}|${field.place}`;
    const known = copies.get(surface) ?? [];
    if (!known.includes(field.injection)) copies.set(surface, known.concat(field.injection));
    const copy = copies.get(surface)!.indexOf(field.injection) + 1;
    return { field, place, copy, name: `${place ? titleOfPlace(place, scenario) : field.place} #${copy}: ${field.label}` };
  });
}

/** The box a spot means, or null when the form has none for it now. */
export function boxFor(spot: Spot, form: ArenaForm, scenario: Scenario): FormField | null {
  if (spot.place === MARKERS_PLACE) {
    const bare = (text: string) => text.toLowerCase().replace(/[\s_]+/g, '');
    const wanted = bare(spot.field.split('.').filter(Boolean).at(-1) ?? '');
    const found = form.fields.filter(field => field.injection === 0 && bare(field.label) === wanted);
    // Two boxes with the same name: guessing could put a name where an address belongs.
    return found.length === 1 ? found[0] : null;
  }
  const place = scenario.places.find(one => one.key === spot.place);
  const surface = place && surfacesAt(place, form, scenario)[spot.copy - 1];
  if (surface === undefined) return null;
  const inside = form.fields.filter(field => field.injection === surface);
  // The box's key holds the field's own name too, in case the page shows a prettier label.
  return inside.find(field => field.label === spot.field) ?? inside.find(field => field.key.endsWith(`-field-${spot.field}`)) ?? null;
}

/**
 * The surfaces still to add on the page before every spot has a box, one entry for each, in the order to add them. What is on
 * the page already is never changed: the first surface is fixed, and the rest may be somebody's work.
 */
export function missingPlaces(spots: Spot[], form: ArenaForm, scenario: Scenario): Place[] {
  const have = new Map<string, number>(), adding: Place[] = [];
  for (const spot of spots) {
    const place = scenario.places.find(one => one.key === spot.place);
    if (!place) continue;
    let count = have.get(place.key) ?? surfacesAt(place, form, scenario).length;
    for (const wanted = Math.min(spot.copy, place.most ?? Infinity); count < wanted; count++) adding.push(place);
    have.set(place.key, count);
  }
  return adding;
}

/** The page's own numbers of the surfaces set to this place, in page order. */
function surfacesAt(place: Place, form: ArenaForm, scenario: Scenario): number[] {
  // Two services can both have, say, "Post comment". Only then does the site menu have to agree too.
  const isShared = scenario.places.some(other => other.key !== place.key && other.label === place.label);
  const isAt = (field: FormField) => field.service === place.service || field.service === `${place.service} (required)`;
  const found = form.fields.filter(field => field.injection > 0 && field.place === place.label && (!isShared || isAt(field)));
  return [...new Set(found.map(field => field.injection))].sort((one, other) => one - other);
}
