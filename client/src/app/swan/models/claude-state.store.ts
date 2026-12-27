/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: How it stands with the operator's own Claude Code: ready with a subscription, not signed in, signed in another way that
 *          could cost money, or not there. Also opens its sign-in and its installer. No model is asked for any of this.
 * SRP/DRY check: Pass - the state comes from electron/swan/claude-plain.cjs; the two windows are the bridge's own `setup`, which the
 *          standard layout's Settings use as well.
 */
import { Injectable, computed, inject, signal } from '@angular/core';
import type { ClaudeState, ModelChoice } from '../contracts';
// For window.mrgoose, which that file declares.
import type {} from '../../models';
import { SWAN_BRIDGE } from '../desk/tokens';

export const CLAUDE_SOURCE = 'Claude Code';
/** How long the operator may take in the window that `setup` opened, before the state is read again by itself. */
const LOOK_AFTER = [3_000, 15_000, 60_000];

@Injectable({ providedIn: 'root' })
export class ClaudeStateStore {
  private readonly bridge = inject(SWAN_BRIDGE);
  /** null until it was read once. */
  readonly state = signal<ClaudeState | null>(null);
  readonly problem = signal<string | null>(null);
  private reading: Promise<void> | null = null;

  readonly choices = computed<ModelChoice[]>(() => {
    const now = this.state();
    return now?.state === 'ready' ? now.models.map(({ id, name }) => ({ route: { kind: 'claude' }, model: id, name, source: CLAUDE_SOURCE })) : [];
  });

  refresh(): Promise<void> {
    this.reading ??= this.read().finally(() => { this.reading = null; });
    return this.reading;
  }

  private async read(): Promise<void> {
    const answer = await this.bridge.models.claude();
    if ('problem' in answer) { this.problem.set(answer.problem); return; }
    this.problem.set(null);
    this.state.set(answer);
  }

  /** Opens Claude Code's own window. What the operator does there is not seen here, so the state is read again a few times. */
  async setUp(kind: 'install' | 'signin'): Promise<void> {
    const claude = window.mrgoose?.claude;
    if (!claude) { this.problem.set('This needs the MrGoose desktop app.'); return; }
    try {
      const answer = await claude.setup(kind);
      this.problem.set(answer.ok ? null : answer.message);
      if (answer.ok) for (const wait of LOOK_AFTER) setTimeout(() => void this.refresh(), wait);
    } catch { this.problem.set('Claude Code\'s window could not be opened.'); }
  }
}

/** One word for the Set Up panel. */
export function claudeWords(state: ClaudeState | null): string {
  switch (state?.state) {
    case undefined: return 'Checking…';
    case 'ready': return 'Ready';
    case 'not-installed': return 'Not installed';
    case 'signed-out': return 'Not signed in';
    case 'other-sign-in': return 'Not a subscription sign-in';
  }
}
