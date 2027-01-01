/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What the Arena's form holds, as the texts an attempt would have, and the way back from such texts to the boxes. Used by
 *          tries, the drafts and whatever brings an old attempt back. The FormTextsModule of core.ts. Ported from Tries.swift.
 * SRP/DRY check: Pass - between a form and its texts only. Names and places are form-places.ts, tries themselves are the Tries screen's.
 */
import type { ArenaForm, FieldId, Filling, FormField, NamedText, Scenario, Spot } from '../contracts';
import { nothing } from './day-time';
import { MARKERS_PLACE, type PlacedBox, boxFor, fieldId, isMessage, placedBoxes } from './form-places';
import { ownFieldName } from './surfaces';

/** Empty boxes are left out, because an attempt does not list those either. */
export function textsOfForm(form: ArenaForm, scenario: Scenario, drafts: ReadonlyMap<FieldId, string> = new Map()): NamedText[] {
  let messages = 0;
  return placedBoxes(form, scenario).flatMap(box => {
    // A web page's box holds plain line breaks only, so this is what it will hold and send.
    const text = (drafts.get(fieldId(box.field)) ?? box.field.value).replace(/\r\n?/g, '\n');
    // Attempts call typed messages by number and give them no place. Empty ones count too.
    if (isMessage(box.field)) return messages++, text ? [{ name: `Message ${messages}`, text }] : [];
    return text ? [{ name: box.name, text, spot: spotIn(box) }] : [];
  });
}

function spotIn({ field, place, copy, name }: PlacedBox): Spot {
  if (field.injection === 0) return { place: MARKERS_PLACE, copy: 1, field: field.label };
  // A surface the challenge does not list keeps the page's words for it, so it is never taken for a message.
  return place ? { place: place.key, copy, field: ownFieldName(field, place) } : { place: field.place, copy: 1, field: name };
}

/**
 * The empty texts are for whatever else stands in the same surfaces, so that nothing from another try is left beside these.
 * Surfaces they do not use are left alone.
 */
export function fillingsForTexts(texts: NamedText[], form: ArenaForm, scenario: Scenario): Filling[] {
  const messages = form.fields.filter(isMessage), taken = new Set<FieldId>(), used = new Set<number>();
  let next = 0;
  const found = texts.map((text): Filling => {
    const box: FormField | null = text.spot ? boxFor(text.spot, form, scenario) : messages[next++] ?? null;
    if (box) taken.add(fieldId(box));
    if (box && box.injection > 0) used.add(box.injection);
    // A box that is not there yet is named, so it can be said which one is still missing.
    return { target: text.spot ? { spot: text.spot, name: text.name } : { field: box ? fieldId(box) : text.name }, text: text.text };
  });
  for (const field of form.fields) {
    if (!used.has(field.injection) || taken.has(fieldId(field))) continue;
    // A menu cannot be emptied, and neither can a day once it is set (day-time.ts).
    const empty = nothing(field);
    if (empty !== null && field.value !== empty) found.push({ target: { field: fieldId(field) }, text: empty });
  }
  return found;
}
