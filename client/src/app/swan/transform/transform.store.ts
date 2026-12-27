/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: State behind the Transform screen: the text, the chain and its lit slot, the filter, what each step made, and which names on
 *          the board would do nothing. The text and the chain are remembered between starts. Everything runs on this computer.
 * SRP/DRY check: Pass - TransformModel.swift. Editing the list of steps is chain.ts, running it is engine/chain-runner.ts, the names
 *          are board/board.store.ts, faint names are engine/idle-finder.ts. The standard Transform page keeps its own chain model.
 */
import { Injectable, computed, inject, signal } from '@angular/core';
import type { Answer, ChainStep, EngineTag, NamedText, PastInHand, SwanTransform, TextScreen } from '../contracts';
import { BoardFilter } from '../board/board-filter';
import type { BoardName } from '../board/board-names';
import type { BoardOwner } from '../board/board-owner';
import { BoardStore } from '../board/board.store';
import { type CanUndo, leaveTextBox } from '../board/screen-undo';
import { EXAMPLE_TEXT } from '../desk/screens';
import { SWAN_ENGINE } from '../desk/tokens';
import { ChainRunner, type KeyedRun, type KeyedStep } from '../engine/chain-runner';
import { IdleFinder } from '../engine/idle-finder';
import { isOwnStep } from '../engine/own-names';
import { copyText } from '../kit/copy';
import { kept } from '../kit/kept';
import { UndoStack } from '../kit/undo-stack';
import { type Chain, copyOf, indexOf, keyed, moved, picked, removed } from './chain';

const FIRST: ChainStep[] = [{ id: 'base64' }];
const LINK = 'https://markbarney.net/dash#chain=';
/** Finding what would do nothing tries every transform once, which takes seconds on a long text; there nothing is faint. */
const MOST_FOR_IDLE = 20_000;
const PAUSE = 120;
const NONE: ReadonlySet<string> = new Set();

@Injectable({ providedIn: 'root' })
export class TransformStore implements SwanTransform, TextScreen, BoardOwner, CanUndo {
  private readonly engine = inject(SWAN_ENGINE);
  private readonly board = inject(BoardStore);
  private readonly runner = new ChainRunner(this.engine);
  private readonly finder = new IdleFinder(this.engine);
  private readonly undoing = new UndoStack<Chain>();

  private readonly text = kept<string>('transform.input', EXAMPLE_TEXT);
  private readonly saved = kept<ChainStep[]>('transform.steps', FIRST);
  private readonly chain = signal<Chain>(started(this.saved()));
  private readonly result = signal<KeyedRun>({ made: new Map(), output: '', failure: null });
  private readonly engineProblem = signal<string | null>(null);
  private readonly idleNames = signal<ReadonlySet<string>>(NONE);
  /** What the last past attempt put in the box, to tell it from typed text. The example was not typed either. */
  private readonly pulled = signal<string | null>(this.text.wasSaved() ? null : EXAMPLE_TEXT);

  private hasStarted = false;
  /** The chain from before typing in a setting began, so the whole edit is one Undo. */
  private beforeSetting: Chain | null = null;
  private running: AbortController | null = null;
  private checking: ReturnType<typeof setTimeout> | undefined;
  /** The text the faint names were worked out for. */
  private idleText = '';

  readonly filter = new BoardFilter(this.board);
  readonly input = computed(() => this.text());
  readonly steps = computed(() => this.chain().steps);
  /** The step the next click swaps. Null: the + slot at the end is lit, and the next click adds a step. */
  readonly lit = computed(() => this.chain().lit);
  readonly litIndex = computed(() => indexOf(this.steps(), this.lit()));
  readonly output = computed(() => this.result().output);
  readonly failure = computed(() => this.result().failure);
  readonly problem = computed(() => this.failure()?.message ?? this.engineProblem() ?? this.board.problem());
  readonly hasOutput = computed(() => this.problem() === null && this.output() !== '');
  /** The step whose setting shows beside the filter: the lit one, or the newest while adding. */
  readonly settingStep = computed(() => this.steps().at(this.litIndex())!);
  /** The website does not have scripts and small codes. */
  readonly hasOwnNames = computed(() => this.steps().some(({ step }) => isOwnStep(step.id)));

  // ── The board ──

  readonly groups = this.board.groups;
  readonly current = computed<ReadonlySet<string>>(() => new Set(this.steps().filter(step => step.key === this.lit()).map(({ step }) => step.id)));
  /** The first name found that would do something, or else the first found. */
  readonly firstMatch = computed(() => {
    const matches = this.filter.matches();
    if (!matches) return null;
    const found = this.groups().flatMap(group => group.names).map(name => name.id).filter(id => matches.has(id));
    return found.find(id => !this.idleNames().has(id)) ?? found[0] ?? null;
  });
  isIdle(id: string): boolean { return this.idleNames().has(id); }
  isFaint(id: string): boolean { return this.isIdle(id) || this.filter.misses(id); }
  nameOf({ step }: KeyedStep): BoardName | undefined { return this.board.names().get(step.id); }

  readonly chainNames = computed(() => (this.board.isReady() ? this.steps().map(({ step }) => this.board.labelOf(step)) : []));

  /** Loads the names once, then runs what was there at the last start. */
  async start(): Promise<void> {
    await this.board.start();
    if (this.hasStarted || !this.board.isReady()) return;
    this.hasStarted = true;
    // A transform that is gone since the last start would otherwise leave a dead step behind.
    const { steps, lit } = this.chain(), known = steps.filter(({ step }) => this.board.isKnown([step]));
    const next = known.length ? known : FIRST.map(keyed);
    this.setChain({ steps: next, lit: lit === null || next.some(step => step.key === lit) ? lit : next.at(-1)!.key });
    this.filter.search();
  }

  // ── Changing the chain ──

  /** Swaps the lit step for this name, or adds it: at the end while + is lit, after the lit step when `adding`. */
  pick(id: string, adding: boolean): void {
    if (this.board.names().has(id)) this.change(adding || this.lit() === null ? 'Add Step' : 'Swap Step', picked(this.chain(), id, adding));
  }

  async pickFirstMatch(adding: boolean): Promise<void> {
    const first = await this.filter.isSettled() ? this.firstMatch() : null;
    if (first) this.pick(first, adding);
  }

  light(key: string | null): void {
    // The setting's box goes away with the step.
    this.closeSetting();
    this.chain.update(chain => ({ ...chain, lit: key }));
    this.findIdle();
  }

  /** Lights the slot this many places along, counting + as the last one. */
  lightNext(by: number): void {
    const steps = this.steps(), at = (this.lit() === null ? steps.length : this.litIndex()) + by;
    if (at >= 0 && at <= steps.length) this.light(steps[at]?.key ?? null);
  }

  canMove(key: string | null, by: number): boolean {
    const at = indexOf(this.steps(), key);
    return at >= 0 && at + by >= 0 && at + by < this.steps().length;
  }
  move(key: string, by: number): void { this.moveTo(key, indexOf(this.steps(), key) + by); }
  /** Puts a step where another one is now. The others close up. */
  moveTo(key: string, place: number): void { this.change('Move Step', moved(this.chain(), key, place)); }
  duplicate(key: string): void { this.change('Duplicate Step', copyOf(this.chain(), key)); }
  /** The chain is never empty, so the last step stays. */
  remove(key: string): void { this.change('Remove Step', removed(this.chain(), key)); }

  clearChain(): void {
    const last = this.steps().at(-1)!;
    if (this.steps().length > 1) this.change('Clear Chain', { steps: [last], lit: last.key });
  }

  setParam(key: string, param: string): void {
    this.beforeSetting ??= this.chain();
    this.setChain({ ...this.chain(), steps: this.steps().map(one => (one.key === key ? { key, step: { ...one.step, param } } : one)) });
  }

  /** Typing in a setting is over: it becomes one Undo. */
  closeSetting(): void {
    if (this.beforeSetting && this.beforeSetting !== this.chain()) this.undoing.remember(this.beforeSetting, 'Change Setting');
    this.beforeSetting = null;
  }

  /** A change that changes nothing gives the same chain back, and leaves no Undo behind. */
  private change(name: string, next: Chain): void {
    if (next === this.chain()) return;
    this.closeSetting();
    leaveTextBox();
    this.undoing.remember(this.chain(), name);
    this.setChain(next);
  }

  private setChain(chain: Chain): void {
    this.chain.set(chain);
    this.saved.set(chain.steps.map(({ step }) => step));
    this.run();
  }

  // ── Undo ──

  get undoName(): string { return this.undoing.undoName; }
  get redoName(): string { return this.undoing.redoName; }
  undo(): void { this.goTo(this.undoing.undo(this.settled())); }
  redo(): void { this.goTo(this.undoing.redo(this.settled())); }
  private settled(): Chain { this.closeSetting(); return this.chain(); }
  private goTo(chain: Chain | null): void { if (chain) this.setChain(chain); }

  /** When the screen goes away, so Undo elsewhere cannot change a chain that is not in view. */
  forgetUndo(): void {
    this.beforeSetting = null;
    this.undoing.clear();
  }

  // ── Text in and out ──

  readonly pullsByItself = true;
  readonly currentText = this.input;
  readonly isUntouched = computed(() => this.text() === '' || this.text() === this.pulled());

  /** Sent here on purpose, so a newer attempt must not replace it. */
  takeText(text: string): void {
    this.pulled.set(null);
    this.setInput(text);
  }
  takePast(past: PastInHand): void {
    if (!past.field) return;
    this.pulled.set(past.field.text);
    this.setInput(past.field.text);
  }

  setInput(text: string): void {
    this.text.set(text);
    this.run();
  }

  copyOutput(): void { if (this.hasOutput()) void copyText(this.output()); }
  useOutputAsInput(): void { if (this.hasOutput()) this.setInput(this.output()); }

  /** What this step made, or null when it has not run. */
  madeBy(key: string): string | null { return this.engineProblem() === null ? this.result().made.get(key) ?? null : null; }
  copyOutputUpTo(key: string): void {
    const text = this.madeBy(key);
    if (text !== null) void copyText(text);
  }

  async copyLink(): Promise<void> {
    if (this.hasOwnNames()) return;
    const answer = await this.engine.link(this.steps().map(({ step }) => step));
    if ('problem' in answer) this.engineProblem.set(answer.problem); else await copyText(LINK + answer.link);
  }

  async insertTag(tag: EngineTag): Promise<void> {
    const text = this.text(), answer = await this.engine.appendTag(text, tag.snippet);
    if ('problem' in answer) { this.engineProblem.set(answer.problem); return; }
    // What was typed meanwhile stays, and the tag goes after it.
    if (this.text() === text) this.setInput(answer.text); else await this.insertTag(tag);
  }

  /** The chain on each text separately, apart from the results kept for the screen. Stops at the first that fails and names it, so
   *  nothing goes back half done. */
  async runOn(fields: readonly NamedText[]): Promise<Answer<NamedText[]>> {
    if (!this.board.isReady()) return { problem: this.board.reason };
    const steps = this.steps(), runner = new ChainRunner(this.engine), done: NamedText[] = [];
    for (const field of fields) {
      const run = await runner.run([...steps], field.text);
      if ('problem' in run) return run;
      if (run.failure) return { problem: `${field.name}: ${run.failure.message}` };
      done.push({ ...field, text: run.output });
    }
    return done;
  }

  // ── Keeping up ──

  /** Runs the chain again. A newer change stops an older run, so a slow result never replaces a fresher one. */
  private async run(): Promise<void> {
    if (!this.hasStarted) return;
    this.running?.abort();
    const running = this.running = new AbortController();
    const run = await this.runner.run([...this.steps()], this.text(), running.signal);
    if (running.signal.aborted) return;
    if ('problem' in run) { this.engineProblem.set(run.problem); return; }
    this.engineProblem.set(null);
    this.result.set(run);
    this.findIdle();
  }

  /** The text the lit slot works on. Undefined when a step before it failed. */
  private get textForLitSlot(): string | undefined {
    if (this.lit() === null) return this.failure() ? undefined : this.output();
    const at = this.litIndex();
    return at === 0 ? this.text() : this.result().made.get(this.steps()[at - 1].key);
  }

  private findIdle(): void {
    clearTimeout(this.checking);
    this.finder.stop();
    if (!this.hasStarted) return;
    const text = this.textForLitSlot;
    if (!text || new TextEncoder().encode(text).length > MOST_FOR_IDLE) {
      this.idleText = '';
      this.idleNames.set(NONE);
    } else if (text !== this.idleText) this.checking = setTimeout(() => void this.checkIdle(text), PAUSE);
  }

  /** When it is stopped, or without an engine, the board simply stays as it is. */
  private async checkIdle(text: string): Promise<void> {
    const idle = await this.finder.idle(text, this.board.names().keys());
    if ('problem' in idle || text !== this.textForLitSlot) return;
    this.idleText = text;
    this.idleNames.set(idle);
  }
}

function started(saved: readonly ChainStep[]): Chain {
  const steps = (saved.length ? saved : FIRST).map(keyed);
  return { steps, lit: steps.at(-1)!.key };
}
