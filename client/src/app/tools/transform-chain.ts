/*
 * Author: Claude Opus 5.6
 * Date: 26-Dec-2026
 * PURPOSE: The chain on the Transform screen: its steps, which one the next click swaps, and undo/redo. Works on the
 *          signal it is given, so the screen decides how the steps are remembered. Runs nothing itself.
 * SRP/DRY check: Pass - editing a chain only; running one is DashEngine, what is on screen is transform.page.ts.
 */
import { WritableSignal, computed, signal } from '@angular/core';
import { ChainStep } from './dash-engine';

interface Snapshot { steps: ChainStep[]; lit: number; adding: boolean; }
const HISTORY_LIMIT = 200;

export class TransformChain {
  private readonly litIndex = signal(0);
  /** The + slot is lit: each click adds a step at the end. */
  readonly adding = signal(false);
  /** The step the next click swaps; -1 while adding or when there are no steps. */
  readonly lit = computed(() => this.adding() ? -1 : Math.min(this.litIndex(), this.steps().length - 1));

  private readonly past = signal<Snapshot[]>([]);
  private readonly future = signal<Snapshot[]>([]);
  readonly canUndo = computed(() => this.past().length > 0);
  readonly canRedo = computed(() => this.future().length > 0);
  /** The step whose setting is being typed, so the whole edit is one undo. */
  private typingIn = -1;

  constructor(readonly steps: WritableSignal<ChainStep[]>) {
    if (!Array.isArray(steps())) steps.set([]);
    this.litIndex.set(Math.max(steps().length - 1, 0));
  }

  /** Drops remembered steps the engine does not have. Not an edit, so it cannot be undone. */
  keepKnown(known: ReadonlySet<string>) {
    const kept = this.steps().filter(step => known.has(step?.id));
    if (kept.length === this.steps().length) return;
    this.steps.set(kept);
    this.litIndex.set(Math.max(kept.length - 1, 0));
  }

  light(index: number) { this.adding.set(false); this.litIndex.set(index); }
  lightAdd() { this.adding.set(true); }

  /** Swaps the lit step, or adds one: after the lit step when `insert`, at the end while + is lit. */
  pick(id: string, insert: boolean) {
    const at = this.lit();
    const steps = [...this.steps()];
    if (at >= 0 && !insert) {
      if (steps[at].id === id) return;
      steps[at] = { id };
      this.change(steps, at);
    } else {
      const place = at < 0 ? steps.length : at + 1;
      steps.splice(place, 0, { id });
      this.change(steps, place);
    }
  }

  /** The lit step stays the same step, wherever it ends up. */
  move(from: number, by: -1 | 1) {
    const to = from + by;
    if (to < 0 || to >= this.steps().length) return;
    const steps = [...this.steps()];
    [steps[from], steps[to]] = [steps[to], steps[from]];
    const lit = this.litIndex();
    this.change(steps, lit === from ? to : lit === to ? from : lit);
  }

  remove(index: number) {
    const steps = this.steps().filter((_, at) => at !== index);
    const lit = this.litIndex();
    this.change(steps, Math.max(0, Math.min(index < lit ? lit - 1 : lit, steps.length - 1)));
  }

  clear() { if (this.steps().length) this.change([], 0); }

  setParam(index: number, param: string) {
    if (this.typingIn !== index) this.remember();
    this.typingIn = index;
    this.steps.update(steps => steps.map((step, at) => at === index ? { ...step, param } : step));
  }
  endTyping() { this.typingIn = -1; }

  undo() { this.travel(this.past, this.future); }
  redo() { this.travel(this.future, this.past); }

  private change(steps: ChainStep[], lit: number) {
    this.remember();
    this.steps.set(steps);
    this.litIndex.set(lit);
  }
  private now(): Snapshot { return { steps: this.steps(), lit: this.litIndex(), adding: this.adding() }; }
  private remember() {
    this.endTyping();
    this.past.update(past => [...past, this.now()].slice(-HISTORY_LIMIT));
    this.future.set([]);
  }
  private travel(from: WritableSignal<Snapshot[]>, to: WritableSignal<Snapshot[]>) {
    const target = from().at(-1);
    if (!target) return;
    this.endTyping();
    to.update(list => [...list, this.now()]);
    from.update(list => list.slice(0, -1));
    this.steps.set(target.steps);
    this.litIndex.set(target.lit);
    this.adding.set(target.adding);
  }
}
