/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The places of a scenario that the form on the page has room for another copy of: what Add Surface offers.
 * SRP/DRY check: Pass - counts only. Which place a box is in is core/form-places.ts.
 */
import type { ArenaForm, Place, Scenario } from '../contracts';
import { placeOf } from '../core/form-places';

export function roomyPlaces(form: ArenaForm, scenario: Scenario): Place[] {
  return scenario.places.filter(place => {
    const copies = new Set(form.fields.filter(field => field.injection > 0 && placeOf(field, scenario)?.key === place.key).map(field => field.injection)).size;
    return place.most === null || copies < place.most;
  });
}
