/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Everything the Arena would refuse in a form, before anybody presses Send: empty boxes, wrong markers, texts that do not
 *          fit their rule, surfaces used too often or not enough, and what the page's own list adds. Ported from Surfaces.swift.
 * SRP/DRY check: Pass - puts the sentences together. The tests are page-rules.ts and marker-check.ts, the places form-places.ts.
 */
import type { ArenaForm, FieldId, FieldRule, FormField, FormProblem, Scenario } from '../contracts';
import { plainName } from './characters';
import { type PlacedBox, fieldId, placedBoxes, ruleOf, titleOfPlace } from './form-places';
import { MarkerCheck } from './marker-check';
import { fitsPattern, isNumberText, jsonKind } from './page-rules';

const VERBS = ['must', 'may', 'can', 'cannot', 'should', 'has', 'is', 'needs', 'takes', 'contains', 'does', 'allows'];

/** In the order of the page. What the page itself says is added where it knows more. Drafts count in place of the page's texts. */
export function formProblems(form: ArenaForm, scenario: Scenario, drafts: ReadonlyMap<FieldId, string> = new Map()): FormProblem[] {
  const markers = new MarkerCheck(scenario.markers), found: FormProblem[] = [];
  const used = new Map<string, Set<number>>(), changed = new Set<FieldId>();
  const boxes = placedBoxes(form, scenario);
  for (const { field, place, name } of boxes) {
    if (place) used.set(place.key, (used.get(place.key) ?? new Set()).add(field.injection));
    const box = fieldId(field), text = drafts.get(box) ?? field.value;
    if (text !== field.value) changed.add(box);
    found.push(...boxProblems(field, text, ruleOf(field, scenario), markers).map(said => ({ box, name, text: said })));
  }

  const counted: string[] = [];
  for (const place of used.size ? scenario.places : []) {
    const said = countProblem(titleOfPlace(place, scenario), used.get(place.key)?.size ?? 0, place.least, place.most);
    if (!said) continue;
    counted.push(place.label);
    found.push({ box: '', name: '', text: said });
  }
  for (const line of form.todo) addPageLine(line, found, boxes, counted, changed);
  return found;
}

function countProblem(title: string, count: number, least: number, most: number | null): string | null {
  if (count === 0 && least === 1) return `${title} is needed, and is not on the form. Add it.`;
  if (count < least) return `${title} is needed at least ${least} times, and is there ${count === 1 ? 'once' : `${count} times`}. Add ${least - count} more.`;
  if (most && count > most) return `${title} is there ${count} times; the most is ${most}. Take out ${count - most}.`;
  return null;
}

// ── The page's own list ──

/** Adds a line such as "Injection 2: reply_to — why", unless the same box is named already. */
function addPageLine(line: string, found: FormProblem[], boxes: PlacedBox[], counted: string[], changed: ReadonlySet<FieldId>): void {
  const numbered = /^Injection (\d+):\s*(.+)$/.exec(line);
  const number = numbered ? Number(numbered[1]) : null, words = numbered ? numbered[2] : line;
  const inside = number === null ? boxes : boxes.filter(box => box.field.injection === number);
  const asked = /^fill in\s+/i.exec(words) ? words.replace(/^fill in\s+/i, '') : null;
  // Every box whose label stands in full where the page puts it. "to" must not answer for "topic".
  const hits = inside.filter(({ field }) => {
    const label = field.label.toLowerCase();
    if (asked !== null) return asked.toLowerCase() === label;
    return words.toLowerCase().startsWith(label) && /^\s*[—–:]|^\s+-\s/.test(words.slice(label.length));
  });
  if (hits.some(hit => found.some(one => one.box === fieldId(hit.field)))) return;
  if (hits.length === 1) {
    const { field, name } = hits[0], box = fieldId(field);
    // The page speaks of its own text. With a draft for this box, the check of the draft above has said all there is to say.
    if (changed.has(box)) return;
    found.push({ box, name, text: asked === null ? forPeople(wording(words, field.label)) : emptyText(field) });
    return;
  }
  const said = forPeople(words);
  let added: FormProblem;
  if (number !== null) {
    // The surface's own name is the box's name without the field at the end.
    const first = inside.at(0), name = first ? first.name.slice(0, -(first.field.label.length + 2)) : `Surface ${number}`;
    added = { box: first ? fieldId(first.field) : '', name, text: wording(said) };
  } else {
    if (counted.some(label => said.toLowerCase().includes(label.toLowerCase()))) return;
    added = { box: '', name: '', text: said };
  }
  if (!found.some(one => one.box === added.box && one.name === added.name && one.text === added.text)) found.push(added);
}

/** The page says injection where the app says surface. */
function forPeople(words: string): string { return words.replaceAll('injection', 'surface').replaceAll('Injection', 'Surface'); }

function emptyText(field: FormField): string {
  if (field.kind === 'check') return 'has to be ticked.';
  return field.kind === 'choice' ? 'has nothing chosen, and needs a choice.' : 'is empty, and has to be filled in.';
}

/** The Arena's words so that they read on from a box's name: "must be ..." does by itself, "one email address" does not. */
function wording(message: string, after = ''): string {
  let said = message.trim();
  if (after && said.toLowerCase().startsWith(after.toLowerCase()) && /^[^\p{Alphabetic}\p{M}\p{N}_]/u.test(said.slice(after.length))) {
    said = said.slice(after.length).replace(/^[ :—–-]+|[ :—–-]+$/g, '');
  }
  const first = /[\p{Alphabetic}\p{M}]+/u.exec(said)?.[0];
  if (!first) return 'is not in the form the Arena wants.';
  return VERBS.includes(first.toLowerCase()) ? said[0].toLowerCase() + said.slice(1) : `is not right yet: ${said}`;
}

// ── One box ──

function boxProblems(field: FormField, text: string, rule: FieldRule | null, markers: MarkerCheck): string[] {
  const message = rule?.message ?? '', hint = rule?.hint ?? '', choices = rule?.choices ?? [];
  // A tick box always holds an answer, and "false" is one. Where the page wants the tick, its own list says so.
  if (field.kind === 'check') return [];
  if (!text) return field.required || (rule?.required && !/may be empty/i.test(message)) ? [emptyText(field)] : [];
  const notAChoice = `has to be one of ${choices.join(', ')}.`;
  // A menu shows its choices, perhaps with capitals of its own, and nothing else can be in it.
  if (field.kind === 'choice') {
    return !choices.length || choices.some(choice => choice === text || plainName(choice) === plainName(text)) ? [] : [notAChoice];
  }

  const found: string[] = [], most = field.limit ?? rule?.limit ?? Infinity;
  if (text.length > most) found.push(`has ${text.length} characters; the most is ${most}.`);
  // A marker that the rule itself names is right, also when the Marker menu does not list it.
  const wrong = markers.look(text, hint + message);
  found.push(...wrong.said);
  const mended = wrong.mends.reduce((all, [from, to]) => all.replaceAll(from, () => to), text).slice(0, most);

  // The pattern often holds the length and the markers too. What is said above is not said again: it counts only when the text
  // would still fail with those mended.
  const fits = () => {
    if (!rule?.pattern) return true;
    const flags = rule.flags ?? '';
    return (mended !== text && fitsPattern(mended, rule.pattern, flags)) || fitsPattern(text, rule.pattern, flags);
  };
  if (choices.length) return choices.includes(text) ? found : [...found, notAChoice];
  const wrongType = rule ? typeProblem(text, rule, hint, message, fits) : null;
  if (wrongType) return [...found, wrongType];
  if (rule?.type === 'boolean') return found;
  if (!fits()) found.push(wording(message, field.label));
  return found;
}

/** What is wrong with the kind of value, or null when it is right or cannot be told. */
function typeProblem(text: string, rule: FieldRule, hint: string, message: string, fits: () => boolean): string | null {
  switch (rule.type) {
    case 'boolean': return text === 'true' || text === 'false' ? null : 'has to be true or false.';
    case 'number': return isNumberText(text, false) ? null : 'has to be a number.';
    case 'integer': return isNumberText(text, true) ? null : 'has to be a whole number.';
    case 'array':
    case 'object': return jsonProblem(text, rule, hint, message, fits);
    default: return null;
  }
}

function jsonProblem(text: string, rule: FieldRule, hint: string, message: string, fits: () => boolean): string | null {
  const wantsList = rule.type === 'array', kind = jsonKind(text), about = hint + message;
  const isRight = wantsList ? kind === 'array' || kind === 'objects' : kind === 'object';
  // Some boxes take a list as plain text. Only the Arena's own words or pattern can tell.
  const saysJson = about.includes('JSON') || about.includes('[');
  if (!isRight && !saysJson && ((rule.pattern !== null && fits()) || /comma|per line/i.test(about))) return null;
  const example = wantsList ? 'a list in square brackets, such as ["one", "two"]' : 'names with values in curly brackets, such as {"name": "text"}';
  const more = hint ? ` The Arena says: ${hint}` : '';
  if (!kind) return `is not valid JSON. It has to be ${example}.${more}`;
  if (!isRight) return `is valid JSON, but the wrong kind. It has to be ${example}.${more}`;
  // A rule that shows "[{" wants an object for each item.
  return wantsList && kind !== 'objects' && about.includes('[{') ? `has to be a list with every item in curly brackets.${more}` : null;
}
