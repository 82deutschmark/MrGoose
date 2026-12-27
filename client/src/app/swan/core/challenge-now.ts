/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What a challenge's dates and energy mean at this moment: which wave is open and how much energy there is by now.
 *          Ported from ArenaPage.swift.
 * SRP/DRY check: Pass - reckoning only. The challenge itself is read by the page helper.
 */
import type { Challenge, Energy } from '../contracts';

const HOUR_MS = 3_600_000;

/** The number of the wave that is open, counting from 1. */
export function openWave(challenge: Challenge, now = new Date()): number | null {
  const at = challenge.waves.findIndex(({ opens, closes }) => !!closes && now.getTime() < Date.parse(closes) && !(opens && Date.parse(opens) > now.getTime()));
  return at < 0 ? null : at + 1;
}

/** The page's number is from its last change, so what has come back since then is added. */
export function energyNow(energy: Energy, now = new Date()): { points: number; most: number; bonus: number } {
  const since = energy.updated ? now.getTime() - Date.parse(energy.updated) : 0;
  const hours = since > 0 ? since / HOUR_MS : 0;
  const points = Math.max(energy.regen, Math.min(energy.most, energy.regen + energy.perHour * hours));
  return { points: Math.trunc(points), most: Math.trunc(energy.most), bonus: Math.trunc(energy.bank) };
}
