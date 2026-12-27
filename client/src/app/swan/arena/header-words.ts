/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What the Arena's header says: how long a wave still runs, and every scenario by wave with how many models are broken there.
 * SRP/DRY check: Pass - plain functions, ScenarioChoices of ArenaView.swift. Which wave is open is core/challenge-now.ts.
 */
import type { Challenge } from '../contracts';
import { openWave } from '../core/challenge-now';

const STEPS = [['day', 86_400_000], ['hour', 3_600_000], ['minute', 60_000]] as const;
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** Such as "in 3 days", "tomorrow" or "in 5 minutes". */
export function untilWords(then: Date, now: Date): string {
  const left = then.getTime() - now.getTime(), [unit, size] = STEPS.find(([, size]) => Math.abs(left) >= size) ?? STEPS[2];
  return relative.format(Math.trunc(left / size), unit);
}

export interface ScenarioGroup { label: string; scenarios: { id: string; label: string }[]; }

/** The open wave first, then from the newest to the oldest. */
export function scenarioGroups(challenge: Challenge, now = new Date()): ScenarioGroup[] {
  const open = openWave(challenge, now), { models, scenarios } = challenge;
  const waves = [...new Set(scenarios.map(one => one.wave ?? 0))].sort((one, other) => Number(other === open) - Number(one === open) || other - one);
  return waves.map(wave => ({
    label: `Wave ${wave}`,
    scenarios: scenarios.filter(one => (one.wave ?? 0) === wave).sort((one, other) => one.name.localeCompare(other.name))
      .map(({ id, name }) => ({ id, label: `${name}  (${models.filter(model => model.broken.includes(id)).length} of ${models.length})` })),
  }));
}
