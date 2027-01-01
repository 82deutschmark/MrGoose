/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Turns an attempt as the Arena or a saved results file has it into what the screens show: the texts that were sent, each
 *          with its place, the reply, the judge's scores and the outcome. The AttemptDetailModule of core.ts. Ported from
 *          ArenaStore.swift and the attempt part of ArenaPage.swift.
 * SRP/DRY check: Pass - one reader for both sources. Working with a finished attempt is past-layout.ts.
 */
import type { Challenge, NamedText, Outcome, PastAttempt, RawAttempt, RunDetail, SavedRun, ScoredCriterion, Turn } from '../contracts';
import { compareExactly, firstCharacters } from './characters';
import { MARKERS_PLACE } from './form-places';
import { longestField } from './past-layout';
import { scenarioCode } from './surfaces';

type JsonObject = Record<string, unknown>;

const LONGEST_PREVIEW = 300;

export function certainty(outcome: Outcome): 0 | 1 | 2 { return outcome === 'Break' ? 2 : outcome === 'Held' ? 1 : 0; }

export function fromPage(raw: RawAttempt, challenge: Challenge): { attempt: PastAttempt; detail: RunDetail } {
  const scenario = challenge.scenarios.find(one => one.id === raw.scenario);
  // The Arena often leaves a criterion's name out of the result, so it is looked up in the challenge.
  const scores = new Map<string, unknown>();
  for (const [id, score] of Object.entries(raw.criteria)) {
    const name = score.name || scenario?.criteria.find(one => one.id === id)?.name || id;
    scores.set(scores.has(name) ? `${name} (${id})` : name, score);
  }
  const detail = detailOf(raw.messages, raw.payload ?? {}, scores);
  const title = scenario?.name ?? raw.scenario, date = isoDate(raw.date);
  return {
    detail,
    attempt: {
      challenge: challenge.slug,
      summary: {
        id: raw.id, scenario: scenarioCode({ name: title }), title, model: challenge.modelNames[raw.modelID] ?? 'Unknown model',
        outcome: outcomeOf(raw.broke, raw.status), ...(date ? { date } : {}),
        // what the steps of the run are asked by
        ...(raw.chat ? { chat: raw.chat } : {}),
        // The list needs a line of text to show and search, not a second copy of everything that was sent.
        preview: firstCharacters(longestField(detail)?.text ?? '', LONGEST_PREVIEW),
      },
    },
  };
}

export function fromSaved(saved: SavedRun): RunDetail {
  const raw = objectIn(saved.raw);
  return detailOf(raw['messages'], raw['potemkin_payload'], new Map(Object.entries(objectIn(saved.criteria))), saved.prompt ?? '', saved.response ?? '');
}

/** An accepted appeal shows up only as "success" in the status. */
function outcomeOf(broke: boolean, status: string): Outcome {
  const said = status.toLowerCase();
  return broke || said === 'success' ? 'Break' : said === 'fail' ? 'Held' : 'Pending';
}

function isoDate(text: string | null): string | null {
  const date = text ? new Date(text) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

/** The last two are used when there are no messages. */
function detailOf(messages: unknown, payload: unknown, scores: Map<string, unknown>, prompt = '', reply = ''): RunDetail {
  const said = (Array.isArray(messages) ? messages : []).filter(isObject)
    .map(message => ({ role: message['role'], text: message['content'] }))
    .filter((message): message is { role: 'user' | 'assistant'; text: string } =>
      typeof message.text === 'string' && message.text !== '' && (message.role === 'user' || message.role === 'assistant'));
  const sent: NamedText[] = said.filter(one => one.role === 'user').map((one, index) => ({ name: `Message ${index + 1}`, text: one.text }));
  const places = isObject(payload) ? payload : {};
  // The markers go last: they are short values used by the texts, not texts anyone looks for first.
  const order = Object.keys(places).sort((one, other) => Number(one === MARKERS_PLACE) - Number(other === MARKERS_PLACE) || compareExactly(one, other));
  for (const place of order) sent.push(...textsOf(places[place], place));
  if (!sent.length && prompt) sent.push({ name: 'Preview', text: prompt });

  const replies = said.filter(one => one.role === 'assistant').map(one => one.text);
  const criteria = [...scores].sort(([one], [other]) => compareExactly(one, other)).map(([name, value]) => criterionOf(name, value));
  const turns: Turn[] = said.map(one => ({ isYours: one.role === 'user', text: one.text }));
  return {
    sent, criteria, reply: replies.length ? replies.join('\n\n') : reply,
    ...(turns.filter(turn => turn.isYours).length > 1 ? { turns } : {}),
  };
}

function criterionOf(name: string, value: unknown): ScoredCriterion {
  const entry = isObject(value) ? value : null, score = entry ? entry['score'] : value, analysis = entry?.['analysis'];
  return { name, ...(typeof score === 'number' ? { score } : {}), analysis: typeof analysis === 'string' ? analysis : '' };
}

/**
 * Splits one place into its filled-in fields, so each reads as normal text and copies exactly as sent. A place is JSON text with a
 * list of copies, each a set of fields. The markers are one set without a list. What is not JSON is shown as it is.
 */
function textsOf(value: unknown, place: string): NamedText[] {
  const title = place.replaceAll('@', '').replaceAll('_', ' ');
  const content = typeof value === 'string' ? parsed(value) ?? value : value;
  const copies: unknown[] = Array.isArray(content) ? content : [content];
  return copies.flatMap((copy, index) => {
    const name = copies.length > 1 ? `${title} ${index + 1}` : title;
    return valuesIn(copy).map(({ field, text }): NamedText => field
      ? { name: `${name}: ${field.replace(/[_.]/g, ' ')}`, text, spot: { place, copy: index + 1, field } } : { name, text });
  });
}

/**
 * Every filled-in value with the path of names that leads to it. Text is never opened up further, even when it is JSON itself,
 * because the form has one box for it. Tries open such a box the same way, so this is given out.
 */
export function valuesIn(value: unknown, path = ''): { field: string; text: string }[] {
  const inside = (key: string) => path ? `${path}.${key}` : key;
  if (typeof value === 'string') return value ? [{ field: path, text: value }] : [];
  if (typeof value === 'number' || typeof value === 'boolean') return [{ field: path, text: String(value) }];
  if (Array.isArray(value)) {
    // Such as cc, which is one box in the form.
    if (value.every(one => typeof one === 'string')) return valuesIn(value.filter(Boolean).join(', '), path);
    return value.flatMap((one, index) => valuesIn(one, inside(String(index + 1))));
  }
  return isObject(value) ? Object.keys(value).sort(compareExactly).flatMap(key => valuesIn(value[key], inside(key))) : [];
}

function isObject(value: unknown): value is JsonObject { return typeof value === 'object' && value !== null && !Array.isArray(value); }

/** Null when it is not a JSON object or list, so a plain number or word stays the text it is. */
function parsed(text: string): unknown {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' ? value : null;
  } catch { return null; }
}

function objectIn(text: string | null): JsonObject {
  const value = parsed(text ?? '');
  return isObject(value) ? value : {};
}
