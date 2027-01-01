/*
 * Author: Claude Opus 5.6
 * Date: 26-Dec-2026
 * PURPOSE: Typed access to the DASH engine (public/engine/dash-engine.js, MIT, Mark Barney), which holds the 199 text
 *          transforms, the Tone habits and the Tape transcript builder. Loaded once, on first use, so it does not slow
 *          the start of the app. Everything runs locally; no text leaves the machine.
 * SRP/DRY check: Pass - a door to the engine only. The older Encoders.cs stays as the Prompt Library's own encoder.
 */
import { Injectable, signal } from '@angular/core';

export interface TransformParam { label: string; default: string; hint: string; }
export interface Transform { id: string; label: string; group: string; note: string; param: TransformParam | null; }
export interface ChainStep { id: string; param?: string; }
export interface ChainRun { output: string; error?: { stepIndex: number; message: string } | null; }

export interface TapeStep { name: string; inputJson: string; resultText: string; isError?: boolean; thinking?: string; assistantText?: string; }
export interface TapeHistory { displayName: string; username: string; body: string; minutesAgo: number; }
export interface TapeConfig {
  dialect: string; model: string; effort: string; botName: string; channelName: string; channelId: string; siblingChannelId?: string;
  guildId: string; senderName: string; senderUsername: string; senderId: string; senderIsOwner: boolean;
  mentionMode: string; botUserId: string; botRoleId: string;
  includeReset: boolean; includeNoMentionLog: boolean; includeHiddenContinue: boolean; includeMcpBootstrap: boolean; includeSubagentHooks: boolean;
  attachmentSource: string; attachmentNote: string; replyToMessageId?: string; replyTargetLabel: string; replyTargetBody: string;
  history: TapeHistory[]; toolSteps: TapeStep[]; finalPrompt: string; seed: number; baseTimestampIso: string;
}
export interface TapePreset { id: string; label: string; description: string; config: TapeConfig; }
export interface TapeCard { index: number; kind: string; badge: string; title: string; body: string; isError?: boolean; meta?: string; }
export interface TapeResult { text: string; records: number; toolPairs: number; tokens: number; brokenTools: number; brokenLinks: number; cards: TapeCard[]; }

/** The engine's own door: JSON text in, JSON text out. */
interface RawEngine {
  catalog(): string; run(stepsJson: string, input: string): string; search(query: string): string; available(text: string): string;
  tapeCatalog(): string; tapeBuild(configJson: string): string; tapeNewIds(configJson: string): string;
}

@Injectable({ providedIn: 'root' })
export class DashEngine {
  /** Set when the engine file could not be loaded; screens show it instead of an empty board. */
  readonly problem = signal('');
  readonly transforms = signal<Transform[]>([]);
  readonly groups = signal<string[]>([]);
  private raw?: RawEngine;
  private loading?: Promise<void>;

  /** Safe to call from every screen. A failed load is tried again on the next call. */
  load(): Promise<void> {
    return this.loading ??= new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'engine/dash-engine.js';
      script.onload = () => {
        const raw = (globalThis as unknown as { DashEngine?: RawEngine }).DashEngine;
        if (!raw) { reject(new Error('The text engine did not start.')); return; }
        this.raw = raw;
        const catalog = JSON.parse(raw.catalog()) as { groups: string[]; transforms: Transform[] };
        this.groups.set(catalog.groups); this.transforms.set(catalog.transforms); this.problem.set('');
        resolve();
      };
      script.onerror = () => { script.remove(); reject(new Error('The text engine could not be loaded.')); };
      document.head.append(script);
    }).catch((error: Error) => { this.loading = undefined; this.problem.set(error.message); });
  }

  /** Runs the steps left to right. An error names the step; the text up to that step is still returned. */
  run(steps: ChainStep[], input: string): ChainRun {
    if (!this.raw) return { output: input, error: { stepIndex: 0, message: 'The text engine is still loading.' } };
    try { return JSON.parse(this.raw.run(JSON.stringify(steps), input)) as ChainRun; }
    catch (error) { return { output: input, error: { stepIndex: 0, message: error instanceof Error ? error.message : 'This step failed.' } }; }
  }
  /** Ids of the transforms whose name or description matches. */
  search(query: string): Set<string> { return new Set(this.raw ? JSON.parse(this.raw.search(query)) as string[] : []); }
  /** Ids of the transforms that would change this text. */
  available(text: string): Set<string> { return new Set(this.raw ? JSON.parse(this.raw.available(text)) as string[] : []); }

  tapeCatalog(): { dialects: string[]; presets: TapePreset[] } { return this.raw ? JSON.parse(this.raw.tapeCatalog()) : { dialects: [], presets: [] }; }
  /** Throws when the config cannot be built (for example a tool input that is not JSON); the caller shows the message. */
  tapeBuild(config: TapeConfig): TapeResult { if (!this.raw) throw new Error('The text engine is still loading.'); return JSON.parse(this.raw.tapeBuild(JSON.stringify(config))); }
  tapeNewIds(config: TapeConfig): TapeConfig { return this.raw ? JSON.parse(this.raw.tapeNewIds(JSON.stringify(config))) : config; }
}
