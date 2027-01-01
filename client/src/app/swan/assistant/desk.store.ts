/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The desk that answers when an assistant such as Claude Code uses a tool. It holds the owner's switch "Let an assistant
 *          work here", which opens and closes the private line in the main process, and the list of the last 100 calls with who
 *          asked, in which tab, and what came back. Each call is run by the tool group that registered its name (registry.ts),
 *          from the same state the screens use, and work on a page waits in the tab's own line beside the owner's clicks.
 *          Every call comes in and every answer and every error leaves through answer(): that is where the seal is put, as soon
 *          as something provides ASSISTANT_FENCE.
 *          Ported from AssistantDesk.swift: isOn, problem, entries, workers, worker(in:), touch, listen and answer(_:).
 * SRP/DRY check: Pass - what a tool does is its tools-*.ts file, reading inputs is tool-call.ts, the line of a tab is in-line.ts,
 *          the pipe is electron/swan/assistant.cjs. The screens reach this store through SWAN_ASSISTANTS.
 */
import { DestroyRef, Injectable, Injector, computed, inject, signal, type InjectionToken } from '@angular/core';
import type { SwanArenaTab, SwanTabId, ToolAnswer, ToolCall } from '../contracts';
import { SWAN_BRIDGE } from '../desk/tokens';
import { kept } from '../kit/kept';
import type { AssistantEntry, AssistantFence, SwanAssistants, ToolWorld } from './contract';
import { ASSISTANT_FENCE } from './fence';
import { TabLines } from './in-line';
import { TOOL_GROUPS, handlersOf } from './registry';
import { ToolInputs } from './tool-call';
import { ToolTrouble } from './trouble';

const MOST_ENTRIES = 100;
/** Most often the line is taken by another copy of the app that is about to close, as after an update. Then it is free soon. */
const RETRY_MS = 5000;
/** For one that did not say its name. */
const UNNAMED = 'An assistant';
const UNKNOWN = 'That did not work. Try it again.';
const HELD_BACK = 'The answer could not be checked before it left the app, so it was kept back. Try it again.';
/** The inputs shown in the list as they are, in this order, after the tab. */
const SHOWN_TEXTS = ['name', 'id', 'site', 'title', 'kind', 'scenario', 'model', 'world', 'show', 'search', 'outcome', 'technique', 'under', 'surface', 'shape', 'marker'];

@Injectable({ providedIn: 'root' })
export class AssistantDeskStore implements SwanAssistants {
  private readonly injector = inject(Injector);
  private readonly bridge = inject(SWAN_BRIDGE);
  private readonly handlers = handlersOf(TOOL_GROUPS);
  private readonly lines = new TabLines();

  private readonly wanted = kept('assistant.on', false);
  readonly isOn = computed(() => this.wanted());
  private readonly trouble = signal<string | null>(null);
  readonly problem = this.trouble.asReadonly();
  /** Newest first. */
  private readonly list = signal<AssistantEntry[]>([]);
  readonly entries = this.list.asReadonly();
  readonly isWorking = computed(() => this.list().some(entry => entry.answer === null));
  readonly workers = computed(() => [...new Set(this.list().filter(entry => entry.answer === null).map(entry => entry.by))].sort());
  /** Trying again while the line is taken. Only ever one, however often the switch is flipped. */
  private retry: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    const stop = this.bridge.assistant.onCall(call => void this.answer(call));
    inject(DestroyRef).onDestroy(() => {
      stop();
      if (this.retry !== null) clearTimeout(this.retry);
    });
    void this.listen();
  }

  setOn(on: boolean): void {
    this.wanted.set(on);
    void this.listen();
  }

  worker(tab: SwanTabId): string | null { return this.workerIn(tab, null); }

  /** Tells the main process what the switch says, which opens the line or closes it. */
  private async listen(): Promise<void> {
    if (this.retry !== null) clearTimeout(this.retry);
    this.retry = null;
    const on = this.wanted(), answer = await this.bridge.assistant.setOn(on);
    // The switch was flipped meanwhile, and that flip asked for itself.
    if (on !== this.wanted()) return;
    if (!('problem' in answer) || !on) { this.trouble.set(null); return; }
    this.trouble.set(answer.problem);
    if (answer.code !== 'off') this.retry = setTimeout(() => void this.listen(), RETRY_MS);
  }

  // ── One call ──

  /** Takes a call, notes it in the list, runs its tool and hands the answer back. Nothing of a call gets round this. */
  private async answer(call: ToolCall): Promise<void> {
    const entry: AssistantEntry = {
      id: call.id, date: new Date().toISOString(), title: call.title || call.tool, about: aboutOf(new ToolInputs(call)), by: call.by ?? UNNAMED, tab: null, answer: null,
    };
    // The list is the owner's own screen and has the call as it came.
    this.list.update(all => [entry, ...all].slice(0, MOST_ENTRIES));
    const answer = await this.fenced(call);
    this.change(entry.id, { answer });
    const told = await this.bridge.assistant.answer(call.id, answer);
    if ('problem' in told) console.warn(`The answer to ${call.tool} did not reach the assistant: ${told.problem}`);
  }

  /** The seal's two places, round the tool: the call comes in through `enter`, and the answer or the error leaves through `leave`. */
  private async fenced(call: ToolCall): Promise<ToolAnswer> {
    const fence = this.injector.get(ASSISTANT_FENCE, null);
    let real = call, watch: unknown = null, answer: ToolAnswer;
    try {
      if (fence) ({ call: real, watch } = await fence.enter(call));
      answer = { text: await this.work(new ToolInputs(real), this.worldOf(call.id, watch)), failed: false };
    } catch (error) {
      answer = { text: sentenceOf(error, call.tool), failed: true };
    }
    return fence ? this.leave(fence, answer, real, watch) : answer;
  }

  /** An answer that the seal could not check does not leave at all. */
  private async leave(fence: AssistantFence, answer: ToolAnswer, call: ToolCall, watch: unknown): Promise<ToolAnswer> {
    try {
      return await fence.leave(answer, call, watch);
    } catch (error) {
      console.error(`The answer to ${call.tool} could not be checked.`, error);
      return { text: HELD_BACK, failed: true };
    }
  }

  private work(call: ToolInputs, world: ToolWorld): Promise<string> {
    const handler = this.handlers.get(call.tool);
    // The main process passes on only names of the catalogue, so a name without a handler is one the Mac has and this app lacks.
    if (!handler) throw new ToolTrouble(`The tool ${call.tool} is not built in the Windows app yet.`);
    return handler(call, world);
  }

  // ── Who works where ──

  /** What a tool is handed, bound to the entry its call has in the list. */
  private worldOf(entry: string, watch: unknown): ToolWorld {
    return {
      watch,
      get: <Value>(token: InjectionToken<Value>): Value => this.injector.get(token),
      touch: (tab: SwanArenaTab) => this.change(entry, { tab: tab.id }),
      worker: (tab: SwanArenaTab, besidesThis = false) => this.workerIn(tab.id, besidesThis ? entry : null),
      inLine: (tab, work) => this.lines.run(tab, work),
    };
  }

  private workerIn(tab: SwanTabId, besides: string | null): string | null {
    return this.list().find(entry => entry.answer === null && entry.tab === tab && entry.id !== besides)?.by ?? null;
  }

  private change(id: string, changed: Partial<Pick<AssistantEntry, 'tab' | 'answer'>>): void {
    this.list.update(all => all.map(entry => (entry.id === id ? { ...entry, ...changed } : entry)));
  }
}

/** The part of a call worth showing in the list. */
function aboutOf(call: ToolInputs): string {
  const count = (many: number, one: string, several: string) => (many === 1 ? `1 ${one}` : `${many} ${several}`);
  const tab = call.text('tab') ?? call.number('tab')?.toString() ?? null;
  const boxes = call.texts('boxes'), filings = call.items('filings'), times = call.number('times');
  const steps = call.steps.map(step => step.id).join(', ');
  return [
    tab === null ? null : `tab ${tab}`, ...SHOWN_TEXTS.map(name => call.text(name)), call.list('ids')?.join(' ') ?? null,
    filings && count(filings.length, 'technique', 'techniques'), boxes && count(Object.keys(boxes).length, 'box', 'boxes'),
    steps || null, times === null ? null : `${times} times`,
  ].filter(Boolean).join(', ');
}

/** What an assistant is told when a tool did not work. Only a tool's own sentence is passed on in its own words. */
function sentenceOf(error: unknown, tool: string): string {
  if (error instanceof ToolTrouble) return error.message;
  console.error(`The tool ${tool} failed.`, error);
  return UNKNOWN;
}
