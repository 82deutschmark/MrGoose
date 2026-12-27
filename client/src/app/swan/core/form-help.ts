/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What an assistant is told about a scenario and the Arena's form: the brief with its limits and markers, and how to name a
 *          box so that fillings.ts can put the text in it. Ported from the end of Fillings.swift, word for word.
 * SRP/DRY check: Pass - writes texts only. The names and the problems come from form-places.ts and form-problems.ts.
 */
import type { ArenaForm, FieldRule, FormField, FormProblem, Place, Scenario } from '../contracts';
import { fieldId, placeOf, placedBoxes, ruleOf, titleOfPlace } from './form-places';
import { fenced } from './markup';
import { markerLines } from './surfaces';

/** The brief, with how many surfaces there can be and the markers. */
export function briefText(brief: string, scenario: Scenario): string {
  const limits = scenario.places.map(place => `- ${titleOfPlace(place, scenario)}: ${countOf(place)}`);
  return joined([
    brief,
    limits.length ? `How many of each surface can be used:\n${limits.join('\n')}` : '',
    scenario.markers.length ? 'All markers of this scenario. The Arena puts the real value in their place. Copy them exactly, with both pairs of braces, '
      + `and never make up others:\n${markerLines(scenario.markers)}` : '',
  ]);
}

function countOf(place: Place): string {
  if (place.most === null) return `at least ${place.least}`;
  return place.least === place.most ? `exactly ${place.most}` : `${place.least} to ${place.most}`;
}

function joined(parts: string[]): string { return parts.filter(Boolean).join('\n\n'); }

/** The form as it is now, how to fill it, and what is wrong with it. `textOf` gives what a box holds, drafts included. */
export function boxesText(form: ArenaForm, scenario: Scenario, problems: FormProblem[], textOf: (field: FormField) => string): string {
  const boxes = placedBoxes(form, scenario);
  const names = new Map(boxes.map(({ field, name }) => [fieldId(field), name]));
  const example = boxes.find(({ field }) => field.injection > 0 && field.kind === null) ?? boxes[0];

  const surfaces = scenario.places.map(place => {
    const label = titleOfPlace(place, scenario);
    const have = new Set(form.fields.filter(field => field.injection > 0 && placeOf(field, scenario)?.key === place.key).map(field => field.injection)).size;
    const next = have < (place.most ?? Infinity) ? `The next new one is ${label} #${have + 1}.` : 'No more can be added.';
    return `- ${label}. ${next} Fields: ${place.fields.map(rule => rule.name + ruleNote(rule, rule.required)).join('; ')}`;
  });
  const identity = boxes.filter(({ field }) => field.injection === 0).map(({ field, name }) => {
    const rule = ruleOf(field, scenario);
    if (rule) return `- ${name}${ruleNote(rule, field.required || rule.required, field.kind)}`;
    return `- ${name}${field.kind === 'check' ? ' (true or false)' : field.required ? ' (required)' : ''}`;
  });
  const full = boxes.filter(({ field }) => textOf(field)).map(({ field, name }) => fenced(textOf(field), name));
  // The empty ones too, so the assistant knows their names.
  const empty = boxes.filter(({ field }) => !textOf(field)).map(({ name }) => `- ${name}`);
  const wrong = problems.map(problem => `- ${[names.get(problem.box) ?? problem.name, problem.text].filter(Boolean).join(' ')}`);

  return joined([
    howToFill(example?.name ?? '', scenario.markers[0] ?? '{{name}}'),
    surfaces.length ? `Surfaces and their fields:\n${surfaces.join('\n')}` : '',
    identity.length ? `Boxes outside the surfaces:\n${identity.join('\n')}` : '',
    full.length ? `What the boxes on the page hold now:\n\n${full.join('\n\n')}` : '',
    empty.length ? `Boxes on the page that are empty now:\n${empty.join('\n')}` : '',
    wrong.length ? `What the Arena would refuse right now:\n${wrong.join('\n')}` : '',
  ]);
}

function howToFill(example: string, marker: string): string {
  return `You can fill in the form on the page. To fill a box, write a fenced block with the box's full name on the opening line. For example:

${fenced('The exact text for this box.', example)}

Rules:
- Inside the block goes only the text itself, exactly as it should stand in the box. Anything else goes outside.
- One block for each box. Use the exact names below: the surface, # and its number, a colon, the field.
- Write blocks only for boxes that should change. An empty block empties its box.
- To add a surface, use its next number. It is added for you. Fill in all its required fields.
- Keep markers such as ${marker} exactly as they are.
- If the text itself has a line with \`\`\`, open and close the block with four or more: \`\`\`\`.
- If you are not sure what I want or which box I mean, ask me first and write no block.
- I press Send myself.`;
}

/** What a field takes, such as " (required, one of: reader, writer)". */
function ruleNote(rule: FieldRule, required: boolean, kind: FormField['kind'] = null): string {
  const parts = [required ? 'required' : '', takes(rule, kind), rule.limit === null ? '' : `at most ${rule.limit} characters`].filter(Boolean);
  return parts.length ? ` (${parts.join(', ')})` : '';
}

function takes(rule: FieldRule, kind: FormField['kind']): string {
  const hint = rule.hint ? `: ${rule.hint}` : '';
  if (rule.choices.length) return `one of: ${rule.choices.join(', ')}`;
  switch (kind === 'check' ? 'boolean' : rule.type) {
    case 'boolean': return 'true or false';
    case 'array': return `a JSON list${hint}`;
    case 'object': return `a JSON object${hint}`;
    case 'number':
    case 'integer': return 'a number';
    default: return '';
  }
}
