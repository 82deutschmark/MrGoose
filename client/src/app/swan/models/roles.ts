/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The rules about picked models: what a model is known by, who is asked in which order, which one is the smallest, which
 *          thinking levels a menu offers and what it calls them. Used by the stores and menus of models/.
 * SRP/DRY check: Pass - plain functions from ModelRoles.swift and ThinkingPicker. Fitting a level to a model is electron/swan's
 *          server-models.cjs, asking is models.store.ts.
 */
import type { ModelChoice, ModelId, ModelRole, Sampling, ServerModel, Thinking } from '../contracts';

export type Presence = 'unknown' | 'there' | 'missing';
export const PRESENCE_WORDS: Record<Presence, string> = { there: 'ready to ask', missing: 'not there', unknown: 'not known yet' };

export const USUAL_SAMPLING: Sampling = { temperature: 1.2, topP: 1 };

export function modelId({ route, model }: ModelChoice): ModelId {
  switch (route.kind) {
    case 'claude': return `claude|${model}`;
    case 'server': return `server|${route.url}|${model}`;
    case 'openCode': return `openCode|${route.provider}|${model}`;
  }
}
export function isSameModel(one: ModelChoice | null, other: ModelChoice | null): boolean { return !!one && !!other && modelId(one) === modelId(other); }

/** Has to be loaded before it answers. A server that does not say, such as one with a single model, counts as having it loaded. */
export function isOnDisk({ loaded }: Pick<ServerModel, 'loaded'>): boolean { return loaded === false; }

export type Roles = Record<ModelRole, ModelChoice | null>;

/** The same model cannot step in for itself, so making it one of main and fallback takes it out of the other. */
export function withRole(roles: Roles, role: ModelRole, choice: ModelChoice | null): Roles {
  const next = { ...roles, [role]: choice };
  if (role === 'main' && isSameModel(choice, roles.fallback)) next.fallback = null;
  if (role === 'fallback' && isSameModel(choice, roles.main)) next.main = null;
  return next;
}

/** Who is asked, in order, each once. `first` is a model picked for this one question. */
export function lineOf(roles: Roles, as: 'answer' | 'translator', first: ModelChoice | null): ModelChoice[] {
  const line = as === 'answer' ? [first ?? roles.main, roles.fallback] : [first ?? roles.translator, roles.main, roles.fallback];
  const asked: ModelChoice[] = [];
  for (const choice of line) if (choice && !asked.some(one => isSameModel(one, choice))) asked.push(choice);
  return asked;
}

const within = (value: number, least: number, most: number, usual: number): number => (Number.isFinite(value) ? Math.min(Math.max(value, least), most) : usual);
/** Kept inside what servers accept, so a slip of the hand cannot make every request fail. */
export function safeSampling({ temperature, topP }: Sampling): Sampling {
  return { temperature: within(temperature, 0, 2, USUAL_SAMPLING.temperature), topP: within(topP, 0.01, 1, USUAL_SAMPLING.topP) };
}

const SCALES: Record<string, number> = { KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12 };
/** The smallest model that says how big it is, as a first guess at a translator. Null when none says. */
export function smallestOf(models: { choice: ModelChoice; detail: string }[]): ModelChoice | null {
  let best: { choice: ModelChoice; size: number } | null = null;
  for (const { choice, detail } of models) {
    const found = /([0-9]+(?:[.,][0-9]+)?)\s*(KB|MB|GB|TB)/.exec(detail);
    const size = found ? Number(found[1].replace(',', '.')) * SCALES[found[2]] : 0;
    if (size > 0 && (!best || size < best.size)) best = { choice, size };
  }
  return best?.choice ?? null;
}

// ── Thinking ──

const ALL: Thinking[] = ['automatic', 'off', 'low', 'medium', 'high'];
const AMOUNTS: Thinking[] = ['low', 'medium', 'high'];
/** What Claude Code can be told. It cannot be told not to think. */
export const CLAUDE_LEVELS: Thinking[] = AMOUNTS;

/** What the menu offers: what the server says the model has, or plain on and off where it does not say or has just the two.
 *  It always holds the current choice, so it never shows nothing. */
export function thinkingChoices(thinking: Thinking, levels: Thinking[]): { id: Thinking; label: string }[] {
  const isOnOff = levels.filter(level => level !== 'off').length < 2;
  const on = AMOUNTS.includes(thinking) ? thinking : levels.find(level => AMOUNTS.includes(level)) ?? 'medium';
  const offered = isOnOff ? ['off', on] : levels;
  return ALL.filter(level => level === 'automatic' || level === thinking || offered.includes(level)).map(id => ({ id, label: thinkingWords(id, isOnOff) }));
}

function thinkingWords(level: Thinking, isOnOff: boolean): string {
  if (level === 'automatic') return 'Automatic';
  if (level === 'off') return 'Off';
  return isOnOff ? 'On' : level[0].toUpperCase() + level.slice(1);
}
