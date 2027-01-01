/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Which model answers and how an answer arrives, for Chat, the Ask a Model drawer, Dossier and Scripts, and what
 *          the main process says about models. They come from the operator's Claude Code, asked a plain question without
 *          tools (electron/swan/claude-plain.cjs), from servers on the operator's own computers
 *          (electron/swan/models.cjs), or from the operator's OpenCode, for what it offers without a bill for each word
 *          (electron/swan/opencode-plain.cjs). There is no route to a paid API. The calls themselves are ModelsBridge in bridge.ts.
 * SRP/DRY check: Pass - types only. ClaudeModel and ClaudeStatus in app/models.ts belong to the standard chat, which
 *          gives Claude tools; this layout never asks that way.
 */
import type { Signal } from '@angular/core';
import type { Answer, Done } from './result';

/** `url`: the server's address in small letters, 127.0.0.1 for localhost, "/v1" at the end and no slash after it.
 *  `provider`: OpenCode's own name for where the model is.
 *  These three are all there is. Main refuses every other kind, and there is no usual one to fall back to. */
export type ModelRoute = { kind: 'claude' } | { kind: 'server'; url: string } | { kind: 'openCode'; provider: string };
/** "claude|{model}", "server|{url}|{model}" or "openCode|{provider}|{model}". */
export type ModelId = string;
export interface ModelChoice { route: ModelRoute; /** for Claude "default" or an id from ClaudeState */ model: string; name: string; /** "Claude Code", the server's name, or what OpenCode calls the provider */ source: string; }

/** One setting for all models; main fits it to each. A server: a level it lacks becomes its first one that is not off, and an off
 *  it cannot do becomes automatic. Claude: automatic sends no effort, low, medium and high send their own, and off, which is
 *  never offered for Claude, goes out as low. OpenCode: the model's own level that comes nearest, or none when it has none. */
export type Thinking = 'automatic' | 'off' | 'low' | 'medium' | 'high';
/** Only servers take these. Claude Code and OpenCode have no way to set them: they are left out, and the answer's end says so (`sampled` false). */
export interface Sampling { /** 0 to 2 */ temperature: number; /** 0.01 to 1 */ topP: number; }

// ── what main knows about models ──

export interface ModelServer { url: string; name: string; hasKey: boolean; /** this computer's LM Studio, one the operator added, or one found on the operator's Tailscale network */ from: 'here' | 'added' | 'tailscale'; }
export interface ServerModel {
  id: string; name: string; /** such as "8B, Q4_K_M, 4.7 GB" or "" */ detail: string;
  /** null when the server does not say */ loaded: boolean | null; /** for unload */ instance?: string;
  /** none when the server does not say */ thinking?: Thinking[];
  /** Load and Unload are offered: LM Studio only. */ canLoad: boolean;
}
/** `off`: nobody answers; `canStart` only for this computer, when the program that starts the server was found.
 *  `refused`: it answered with an error; `wantsKey` for 401, 403 and a key that could not be read. */
export type ServerState = { state: 'on'; models: ServerModel[] } | { state: 'off'; reason: string; canStart: boolean } | { state: 'refused'; reason: string; wantsKey: boolean };
/** A computer of the operator's own on Tailscale. Phones, TVs, tagged and shared ones are left out. */
export interface NetworkComputer { name: string; address: string; system: string; online: boolean; }

/** `ready` only with a subscription sign-in. `other-sign-in`: signed in some other way, which could cost money, so no model
 *  is offered. A sign-in main cannot name counts as `other-sign-in`. */
export type ClaudeState =
  | { state: 'ready'; version: string; /** "default", named "Claude Code, your subscription", is first */ models: { id: string; name: string }[] }
  | { state: 'not-installed' } | { state: 'signed-out'; version: string } | { state: 'other-sign-in'; version: string };

/** `why` it is offered: part of the plan with a fixed price, free at OpenCode, or on a computer of the operator's own. */
export interface OpenCodeModel {
  id: string; provider: string; name: string; /** what OpenCode calls the provider */ source: string; why: 'plan' | 'free' | 'own';
  /** none when the model has no levels that this layout knows */ thinking: Thinking[]; /** it takes pictures */ pictures: boolean;
}
/** `leftOut`: how many models are not offered because asking them could cost money. `canStart`: its program was found. */
export type OpenCodeState = { state: 'ready'; version: string; models: OpenCodeModel[]; leftOut: number } | { state: 'off'; canStart: boolean };

/** What goes to a model. The store has put the attachments before the words and joined two messages in a row from one side. */
export interface PlainMessage { role: 'user' | 'assistant'; text: string; /** names from PicturesBridge.save */ pictures?: ChatPicture[]; }
export interface ModelQuestion {
  /** A new UUID for each question. */
  requestId: string;
  /** Who is asked, in order, each once, one to three. The next one only when the one before failed before its first word. */
  line: ModelChoice[];
  /** The whole chat, oldest first. Nothing is remembered from one question to the next. */
  messages: PlainMessage[];
  thinking: Thinking; sampling?: Sampling;
}

// ── a chat ──

export type AttachmentKind = 'brief' | 'boxes' | 'result' | 'page';
/** What of the Arena went along with a question, exactly as it was sent. */
export interface ChatAttachment { kind: AttachmentKind; name: string; text: string; }
/** `file`: its name under data/swan/pictures; the bytes come from PicturesBridge.read. `name`: what the operator's file was called. */
export interface ChatPicture { file: string; name: string; }
/** No tools: no way of asking has any, so an answer never lists one. */
export interface ChatMessage {
  id: string; role: 'user' | 'assistant'; text: string; reasoning: string;
  problem?: string; speaker?: string; byFallback?: boolean; passedOver?: string; /** tokens a second */ speed?: number;
  seen?: ChatAttachment[]; pictures?: ChatPicture[];
}

/** An answer as it comes in, from main and so from SwanModels.ask. Exactly one `end` closes it, whatever happened; nothing comes after. */
export type AnswerPart =
  /** A server is loading the model; no words yet. */
  | { type: 'loading'; model: ModelChoice }
  /** Who is answering. Before the first word, and again when the fallback steps in. */
  | { type: 'speaker'; model: ModelChoice; byFallback: boolean; passedOver?: string }
  | { type: 'text'; text: string }
  | { type: 'thinking'; text: string }
  /** Only from a server that says it. Never worked out here. */
  | { type: 'speed'; tokensPerSecond: number }
  /** `sampled`: the sampling asked for was used. False with Claude and OpenCode, after a server refused it, and when none was asked for. */
  | { type: 'end'; outcome: 'complete' | 'stopped' | 'failed'; problem?: string; /** Only after a line of one model failed before its first word: nobody was there, or somebody was and said nothing. */ cause?: 'unreached' | 'empty'; sampled: boolean };

export interface AskRequest {
  messages: ChatMessage[];
  /** For this one question, in place of the main model. */
  first?: ModelChoice;
  /** `translator`: the translator's line of models, thinking off, with the sampling set on Scripts. */
  as?: 'answer' | 'translator';
  /** Leave out for the thinking set on the model card. */
  thinking?: Thinking;
  onPart: (part: AnswerPart) => void;
}
export interface AskHandle { /** Ends with `stopped`. */ stop(): void; /** After `end`, never rejects. */ finished: Promise<void>; }

export type ModelRole = 'main' | 'fallback' | 'translator';

/** Implemented by models/models.store.ts, ModelsStore. It makes the line of models: `first` or main, then the fallback; for the
 *  translator `first` or translator, then main, then the fallback. */
export interface SwanModels {
  readonly main: Signal<ModelChoice | null>;
  readonly fallback: Signal<ModelChoice | null>;
  readonly translator: Signal<ModelChoice | null>;
  readonly thinking: Signal<Thinking>;
  readonly sampling: Signal<Sampling>;
  /** Everything that can be picked right now, Claude Code first. */
  readonly choices: Signal<ModelChoice[]>;
  /** True while neither main nor fallback is picked: buttons that ask are off then. */
  readonly nonePicked: Signal<boolean>;
  pick(role: ModelRole, choice: ModelChoice | null): void;
  setThinking(thinking: Thinking): void;
  setSampling(sampling: Sampling): void;
  refresh(): Promise<Answer<Done>>;
  ask(request: AskRequest): AskHandle;
}
