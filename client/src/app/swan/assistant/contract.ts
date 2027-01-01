/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What the desk for assistants offers: to the screens (the switch, the list of what was asked, who is working where), to
 *          the tools it runs (ToolWorld, ToolHandler, ToolGroup), and to the seal, which comes in a later wave (AssistantFence).
 *          contracts/index.ts gives these out with the other contracts, so a screen imports them from '../contracts'.
 * SRP/DRY check: Pass - types only. The desk is desk.store.ts, the tools are the tools-*.ts files, the list of them registry.ts.
 */
import type { InjectionToken, Signal } from '@angular/core';
import type { SwanTabId } from '../contracts/arena-calls';
import type { ToolAnswer, ToolCall } from '../contracts/bridge';
import type { Answer, IsoDate } from '../contracts/result';
import type { SwanArenaTab } from '../contracts/services';
import type { ToolInputs } from './tool-call';

/** One use of a tool, for the list. */
export interface AssistantEntry {
  /** The call's own id. */
  readonly id: string;
  readonly date: IsoDate;
  /** What the app calls the tool, such as "Read form". */
  readonly title: string;
  /** The part of the inputs worth showing, such as "tab 2, 3 boxes". */
  readonly about: string;
  /** Which assistant it is, by the name it gave. "An assistant" for one that gave none. */
  readonly by: string;
  /** The tab it works in, once that is known. */
  readonly tab: SwanTabId | null;
  /** null while it is being worked on. */
  readonly answer: ToolAnswer | null;
}

/** Implemented by assistant/desk.store.ts, AssistantDeskStore. Token: SWAN_ASSISTANTS. */
export interface SwanAssistants {
  /** "Let an assistant work here". Kept, and off until the owner turns it on. */
  readonly isOn: Signal<boolean>;
  setOn(on: boolean): void;
  /** Why the line for assistants is not open although the switch is on. */
  readonly problem: Signal<string | null>;
  /** The last 100 calls, newest first. */
  readonly entries: Signal<readonly AssistantEntry[]>;
  readonly isWorking: Signal<boolean>;
  /** Everybody who is working now, each once. */
  readonly workers: Signal<string[]>;
  /** Who is working in a tab right now. null for nobody. Reads a signal, so it can be used in a template. */
  worker(tab: SwanTabId): string | null;
}

/** What a tool is handed beside its inputs. Made anew for each call, so it knows which entry of the list the work is for. */
export interface ToolWorld {
  /** A store by its token, fetched at the moment it is needed (docs/swan-layout-contracts.md, section 7). */
  get<Value>(token: InjectionToken<Value>): Value;
  /** The call works in this tab from now on, so that the row of tabs can show it. */
  touch(tab: SwanArenaTab): void;
  /** Who is working in a tab right now. `besidesThis` leaves out the call that asks. */
  worker(tab: SwanArenaTab, besidesThis?: boolean): string | null;
  /** Work on a tab's page, in the same line as the owner's own clicks there: it waits while the tab is busy, runs one at a time
   *  for each tab, and tries again for about a minute when the page is taken. Gives the value, or throws the problem's sentence. */
  inLine<Value extends object>(tab: SwanArenaTab, work: () => Promise<Answer<Value>>): Promise<Value>;
  /** What the seal noted for this call when it came in. null until there is a seal. */
  readonly watch: unknown;
}

/** What a tool does. It answers in plain text; what goes wrong is thrown as a ToolTrouble (trouble.ts). */
export type ToolHandler = (call: ToolInputs, world: ToolWorld) => Promise<string>;

/** The tools of one part of the app, by their names in mcp/swan-catalog.cjs. Each group is a file of its own, with one row in registry.ts. */
export interface ToolGroup { readonly tools: Readonly<Record<string, ToolHandler>>; }

/**
 * The seal's two places at the desk. Every call comes in through `enter` and every answer and every error leaves through `leave`,
 * and nothing gets round them. Provided under ASSISTANT_FENCE (fence.ts) in a later wave; until then calls and answers pass as they are.
 */
export interface AssistantFence {
  /** Before the tool. May give the call back changed, as when a label stands for a real name again, and may stop it by throwing a
   *  ToolTrouble. `watch` is handed to the tool as ToolWorld.watch and to `leave`. */
  enter(call: ToolCall): Promise<{ call: ToolCall; watch: unknown }>;
  /** After the tool, for an answer and for an error alike. `watch` is null when `enter` itself stopped the call. */
  leave(answer: ToolAnswer, call: ToolCall, watch: unknown): Promise<ToolAnswer>;
}
