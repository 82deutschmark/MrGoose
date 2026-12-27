/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The operator's main model, the one that steps in for it, and the translator, picked once and used by Chat, the drawer, Dossier
 *          and Scripts; and the one way this layout asks a model anything. A question goes to the main process, which knows three
 *          kinds of route only: Claude Code by subscription, the operator's own servers, and OpenCode without a bill for each word.
 * SRP/DRY check: Pass - ModelRoles.swift. The order and the levels are roles.ts, the text is plain-messages.ts, what there is to
 *          pick comes from servers.store.ts, claude-state.store.ts and opencode-state.store.ts, and falling back is electron/swan/models.cjs.
 */
import { DestroyRef, Injectable, computed, inject } from '@angular/core';
import type { Answer, AnswerPart, AskHandle, AskRequest, Done, Kept, ModelChoice, ModelRole, Sampling, SwanModels, Thinking } from '../contracts';
import { SWAN_BRIDGE } from '../desk/tokens';
import { kept } from '../kit/kept';
import { ClaudeStateStore } from './claude-state.store';
import { OpenCodeStateStore } from './opencode-state.store';
import { plainMessages } from './plain-messages';
import { CLAUDE_LEVELS, USUAL_SAMPLING, isOnDisk, isSameModel, lineOf, modelId, safeSampling, smallestOf, withRole, type Presence, type Roles } from './roles';
import { ServersStore } from './servers.store';

const NOBODY = 'Pick a model under Models first.';

@Injectable({ providedIn: 'root' })
export class ModelsStore implements SwanModels {
  private readonly bridge = inject(SWAN_BRIDGE).models;
  private readonly servers = inject(ServersStore);
  private readonly claude = inject(ClaudeStateStore);
  private readonly openCode = inject(OpenCodeStateStore);

  private readonly kept: Record<ModelRole, Kept<ModelChoice | null>> = {
    main: kept<ModelChoice | null>('models.main', null), fallback: kept<ModelChoice | null>('models.fallback', null), translator: kept<ModelChoice | null>('models.translator', null),
  };
  private readonly keptThinking = kept<Thinking>('models.thinking', 'automatic');
  /** Higher than most servers' own setting on purpose: odd word choices are wanted there, at the price of a slip now and then. */
  private readonly keptSampling = kept<Sampling>('models.sampling', USUAL_SAMPLING);
  private readonly keptStars = kept<string[]>('models.stars', []);

  readonly main = computed(() => this.kept.main());
  readonly fallback = computed(() => this.kept.fallback());
  readonly translator = computed(() => this.kept.translator());
  readonly thinking = computed(() => this.keptThinking());
  readonly sampling = computed(() => this.keptSampling());
  readonly stars = computed<ReadonlySet<string>>(() => new Set(this.keptStars()));
  readonly choices = computed(() => [...this.claude.choices(), ...this.servers.all().map(one => one.choice), ...this.openCode.choices()]);
  readonly nonePicked = computed(() => !this.main() && !this.fallback());
  /** The smallest model a server lists a size for. Claude and OpenCode never are. */
  readonly smallest = computed(() => smallestOf(this.servers.all().map(({ choice, model }) => ({ choice, detail: model.detail }))));
  /** Whom a chat asks while no role is picked: one with a star, else one that is loaded already. */
  readonly suggested = computed(() => this.choices().find(choice => this.stars().has(modelId(choice))) ?? this.servers.all().find(one => !isOnDisk(one.model))?.choice ?? null);

  /** Questions under way, by request. */
  private readonly asked = new Map<string, (part: AnswerPart) => void>();

  constructor() {
    inject(DestroyRef).onDestroy(this.bridge.onPart(({ requestId, part }) => this.asked.get(requestId)?.(part)));
  }

  // ── Picking ──

  pick(role: ModelRole, choice: ModelChoice | null): void {
    const next = withRole(this.roles(), role, choice);
    for (const one of ['main', 'fallback', 'translator'] as const) this.kept[one].set(next[one]);
  }
  setThinking(thinking: Thinking): void { this.keptThinking.set(thinking); }
  setSampling(sampling: Sampling): void { this.keptSampling.set(safeSampling(sampling)); }

  star(choice: ModelChoice): void {
    const id = modelId(choice), stars = this.keptStars();
    this.keptStars.set(stars.includes(id) ? stars.filter(one => one !== id) : [...stars, id].sort());
  }

  private roles(): Roles { return { main: this.main(), fallback: this.fallback(), translator: this.translator() }; }

  // ── What is there ──

  /** Once per launch, by the model card in the sidebar. */
  async start(): Promise<void> { await Promise.all([this.claude.refresh(), this.openCode.refresh(), this.servers.start()]); }

  async refresh(): Promise<Answer<Done>> {
    await Promise.all([this.claude.refresh(), this.openCode.refresh(), this.servers.refresh()]);
    const problem = this.servers.problem() ?? this.claude.problem() ?? this.openCode.problem();
    return problem ? { problem } : { done: true };
  }

  /** Whether a picked model can be asked right now, as of the last look. */
  presenceOf(choice: ModelChoice): Presence {
    if (choice.route.kind === 'claude') {
      const now = this.claude.state();
      if (!now) return 'unknown';
      // One that Claude Code does not list by itself can still be there, so only the sign-in counts.
      return now.state === 'ready' ? 'there' : 'missing';
    }
    if (choice.route.kind === 'openCode') return !this.openCode.state() ? 'unknown' : this.openCode.find(choice) ? 'there' : 'missing';
    if (!this.servers.isKnown()) return 'unknown';
    const { url } = choice.route, server = this.servers.servers().find(one => one.url === url);
    if (!server) return 'missing';
    if (this.servers.stateOf(url).state === 'checking') return 'unknown';
    return this.servers.choicesOf(server).some(one => isSameModel(one.choice, choice)) ? 'there' : 'missing';
  }

  levelsOf(choice: ModelChoice | null): Thinking[] {
    if (!choice) return [];
    if (choice.route.kind === 'claude') return CLAUDE_LEVELS;
    if (choice.route.kind === 'openCode') return this.openCode.find(choice)?.model.thinking ?? [];
    return this.servers.all().find(one => isSameModel(one.choice, choice))?.model.thinking ?? [];
  }

  // ── Asking ──

  ask({ messages, first, as = 'answer', thinking, onPart }: AskRequest): AskHandle {
    const requestId = crypto.randomUUID(), line = lineOf(this.roles(), as, first ?? null);
    let isOver = false, finish = () => {};
    const finished = new Promise<void>(resolve => { finish = resolve; });
    const take = (part: AnswerPart) => {
      if (isOver) return;
      isOver = part.type === 'end';
      if (isOver) this.asked.delete(requestId);
      // A listener that trips must not leave the asker waiting for ever.
      try { onPart(part); } finally { if (isOver) finish(); }
    };
    const failed = (problem: string) => take({ type: 'end', outcome: 'failed', problem, sampled: false });
    // Later, because whoever asks has the handle only after this.
    if (!line.length) { queueMicrotask(() => failed(NOBODY)); return { stop: () => {}, finished }; }
    this.asked.set(requestId, take);
    const isTranslation = as === 'translator';
    void this.bridge.ask({
      requestId, line, messages: plainMessages(messages), thinking: thinking ?? (isTranslation ? 'off' : this.thinking()),
      ...(isTranslation ? { sampling: safeSampling(this.sampling()) } : {}),
    }).then(answer => { if ('problem' in answer) failed(answer.problem); });
    return { finished, stop: () => { if (!isOver) void this.bridge.stop({ requestId }); } };
  }
}
