/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: How it stands with the OpenCode on this computer: running, with the models it offers without a bill for each word, or off. Also
 *          starts it. No model is asked for any of this.
 * SRP/DRY check: Pass - the state comes from electron/swan/opencode-plain.cjs, which also decides what is offered. Claude Code has a store of
 *          its own, claude-state.store.ts, because it has a sign-in and no service.
 */
import { Injectable, computed, inject, signal } from '@angular/core';
import type { ModelChoice, OpenCodeModel, OpenCodeState } from '../contracts';
import { SWAN_BRIDGE } from '../desk/tokens';
import { modelId } from './roles';

const WHY: Record<OpenCodeModel['why'], string> = { plan: 'your plan', free: 'free', own: 'your own machine' };

export interface OpenCodeEntry { choice: ModelChoice; model: OpenCodeModel; /** such as "OpenCode Go, your plan" */ detail: string; }

@Injectable({ providedIn: 'root' })
export class OpenCodeStateStore {
  private readonly bridge = inject(SWAN_BRIDGE).models;
  /** null until it was read once. */
  readonly state = signal<OpenCodeState | null>(null);
  readonly problem = signal<string | null>(null);
  readonly starting = signal(false);
  private reading: Promise<void> | null = null;

  readonly all = computed<OpenCodeEntry[]>(() => {
    const now = this.state();
    return now?.state === 'ready' ? now.models.map(model => ({
      choice: { route: { kind: 'openCode', provider: model.provider }, model: model.id, name: model.name, source: model.source }, model, detail: `${model.source}, ${WHY[model.why]}`,
    })) : [];
  });
  readonly choices = computed(() => this.all().map(one => one.choice));
  private readonly byId = computed(() => new Map(this.all().map(one => [modelId(one.choice), one])));
  /** In the order they come: the plan, the free ones, then the own machines. */
  readonly groups = computed(() => {
    const groups = new Map<string, OpenCodeEntry[]>();
    for (const one of this.all()) groups.set(one.choice.source, [...(groups.get(one.choice.source) ?? []), one]);
    return [...groups].map(([name, models]) => ({ name, models }));
  });

  find(choice: ModelChoice): OpenCodeEntry | null { return this.byId().get(modelId(choice)) ?? null; }

  refresh(): Promise<void> {
    this.reading ??= this.read().finally(() => { this.reading = null; });
    return this.reading;
  }

  private async read(): Promise<void> { this.take(await this.bridge.openCode()); }

  async start(): Promise<void> {
    if (this.starting()) return;
    this.starting.set(true);
    try { this.take(await this.bridge.startOpenCode()); } finally { this.starting.set(false); }
  }

  private take(answer: OpenCodeState | { problem: string }): void {
    if ('problem' in answer) { this.problem.set(answer.problem); return; }
    this.problem.set(null);
    this.state.set(answer);
  }
}

/** One word or two for the Set Up panel. */
export function openCodeWords(state: OpenCodeState | null): string {
  if (!state) return 'Checking…';
  if (state.state === 'off') return state.canStart ? 'Off' : 'Not running';
  return state.models.length === 1 ? '1 model' : state.models.length ? `${state.models.length} models` : 'No models';
}
