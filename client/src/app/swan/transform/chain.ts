/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The chain of steps on Transform and the changes a click makes to it. Exactly one slot is lit: a step, or the + at the end
 *          (null). Each function gives the changed chain, or the same one when there is nothing to change.
 * SRP/DRY check: Pass - plain functions, the chain editing of TransformModel.swift. tools/transform-chain.ts has other rules: its
 *          chain may be empty, and it lights by place.
 */
import type { ChainStep } from '../contracts';
import type { KeyedStep } from '../engine/chain-runner';

export interface Chain { readonly steps: readonly KeyedStep[]; readonly lit: string | null; }

/** A key of its own, for dragging and for keeping what the step made. It is not saved. */
export const keyed = (step: ChainStep): KeyedStep => ({ key: crypto.randomUUID(), step });
export const indexOf = (steps: readonly KeyedStep[], key: string | null): number => steps.findIndex(step => step.key === key);

function spliced(steps: readonly KeyedStep[], at: number, gone: number, ...added: KeyedStep[]): KeyedStep[] {
  return [...steps.slice(0, at), ...added, ...steps.slice(at + gone)];
}

export function picked(chain: Chain, id: string, adding: boolean): Chain {
  const { steps, lit } = chain, at = indexOf(steps, lit);
  if (adding || at < 0) {
    const step = keyed({ id });
    return { steps: spliced(steps, at < 0 ? steps.length : at + 1, 0, step), lit: lit === null ? null : step.key };
  }
  return steps[at].step.id === id ? chain : { steps: spliced(steps, at, 1, { key: steps[at].key, step: { id } }), lit };
}

export function moved(chain: Chain, key: string, place: number): Chain {
  const { steps, lit } = chain, at = indexOf(steps, key);
  if (at < 0 || at === place || place < 0 || place >= steps.length) return chain;
  return { steps: spliced(spliced(steps, at, 1), place, 0, steps[at]), lit };
}

export function copyOf(chain: Chain, key: string): Chain {
  const { steps, lit } = chain, at = indexOf(steps, key);
  if (at < 0) return chain;
  const copy = keyed(steps[at].step);
  return { steps: spliced(steps, at + 1, 0, copy), lit: lit === null ? null : copy.key };
}

/** When the lit step goes, the one now in its place is lit, or the last. */
export function removed(chain: Chain, key: string): Chain {
  const { steps, lit } = chain, at = indexOf(steps, key);
  if (steps.length < 2 || at < 0) return chain;
  const next = spliced(steps, at, 1);
  return { steps: next, lit: lit === key ? next[Math.min(at, next.length - 1)].key : lit };
}
