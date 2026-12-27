/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: State behind the Tone screen: one message, the tone the sliders are set to, whom it began as, the result, and the tones
 *          saved by name. All of it is remembered between starts.
 * SRP/DRY check: Pass - ToneModel.swift. What a tone means is tools/tone.ts, running it is engine/chain-runner.ts.
 */
import { Injectable, computed, inject, signal } from '@angular/core';
import type { PastInHand, TextScreen } from '../contracts';
import { HABITS, type HabitId, type NamedTone, PEOPLE, START, type Tone, soundsLike, toneSteps } from '../../tools/tone';
import { savedWith, savedWithout } from '../board/saved-names';
import { type CanUndo, leaveTextBox } from '../board/screen-undo';
import { EXAMPLE_TEXT } from '../desk/screens';
import { SWAN_ENGINE } from '../desk/tokens';
import { ChainRunner } from '../engine/chain-runner';
import { kept } from '../kit/kept';
import { UndoStack } from '../kit/undo-stack';

/** Everything a click can change, and so what Undo brings back. */
interface Draft {
  tone: Tone;
  /** The person picked last. The sliders may have moved since. */
  person: NamedTone | null;
}

const TYPING_PAUSE = 60;
const LAST_ROLL = 999_999;

@Injectable({ providedIn: 'root' })
export class ToneStore implements TextScreen, CanUndo {
  private readonly runner = new ChainRunner(inject(SWAN_ENGINE));
  private readonly undoing = new UndoStack<Draft>();

  private readonly text = kept<string>('tone.text', EXAMPLE_TEXT);
  private readonly draft = kept<Draft>('tone.draft', { tone: START, person: PEOPLE[0] });
  private readonly tones = kept<NamedTone[]>('tone.saved', []);
  private readonly result = signal('');
  private readonly shownProblem = signal<string | null>(null);
  /** What the last past attempt put in the box, to tell it from typed text. The example was not typed either. */
  private readonly pulled = signal<string | null>(this.text.wasSaved() ? null : EXAMPLE_TEXT);

  private hasStarted = false;
  /** From before a slider began to move, so the whole drag is one Undo. */
  private beforeDrag: Draft | null = null;
  private waiting: ReturnType<typeof setTimeout> | undefined;
  private running: AbortController | null = null;

  readonly input = computed(() => this.text());
  readonly output = this.result.asReadonly();
  readonly problem = this.shownProblem.asReadonly();
  readonly tone = computed(() => this.draft().tone);
  readonly person = computed(() => this.draft().person);
  readonly saved = computed(() => this.tones());
  /** True once a slider moved away from the person picked. */
  readonly isChanged = computed(() => { const person = this.person(); return person !== null && !soundsLike(this.tone(), person); });
  /** Every slider at none. */
  readonly isSilent = computed(() => !Object.keys(this.tone().strengths).length);
  readonly suggestedName = computed(() => { const person = this.person(); return person ? person.name + (this.isChanged() ? ', changed' : '') : 'My tone'; });

  start(): void {
    this.hasStarted = true;
    void this.refresh();
  }

  // ── Changing the tone ──

  isPicked(person: NamedTone): boolean { const picked = this.person(); return picked?.name === person.name && soundsLike(picked, person); }

  /** The person's habits. The language and the roll stay, because they belong to the text. */
  pick(person: NamedTone): void { this.change('Pick Person', { person, tone: { ...this.tone(), strengths: person.strengths, fancy: person.fancy } }); }

  strengthOf(habit: HabitId): number { return this.tone().strengths[habit] ?? 0; }
  setStrength(habit: HabitId, strength: number): void {
    const { [habit]: _, ...others } = this.tone().strengths;
    this.adjust(`Change ${HABITS.find(({ id }) => id === habit)!.name}`, { strengths: strength > 0 ? { ...others, [habit]: strength } : others });
  }
  setFancy(fancy: number): void { this.adjust('Change Fancy Emojis', { fancy }); }
  setLanguage(language: string): void { this.change('Change Language', { ...this.draft(), tone: { ...this.tone(), language } }); }
  setRoll(roll: number): void { this.change('Change Roll', { ...this.draft(), tone: { ...this.tone(), roll: Math.min(Math.max(Math.trunc(roll), 0), LAST_ROLL) } }); }
  rollAgain(): void { this.setRoll(this.tone().roll >= LAST_ROLL ? 0 : this.tone().roll + 1); }
  clear(): void { this.change('Clear Tone', { person: null, tone: { ...this.tone(), strengths: {}, fancy: 0 } }); }

  /** A slider was picked up with the pointer, or let go. */
  startDrag(): void { this.beforeDrag = this.draft(); }
  endDrag(name: string): void {
    const before = this.beforeDrag;
    this.beforeDrag = null;
    if (before && !isSame(before, this.draft())) this.remember(before, name);
  }

  /** During a drag nothing is noted for Undo; endDrag does that. The arrow keys move a slider without a drag. */
  private adjust(name: string, part: Partial<Tone>): void {
    const next = { ...this.draft(), tone: { ...this.tone(), ...part } };
    if (this.beforeDrag) this.setDraft(next); else this.change(name, next);
  }

  private change(name: string, next: Draft): void {
    if (isSame(next, this.draft())) return;
    this.remember(this.draft(), name);
    this.setDraft(next);
  }

  private remember(before: Draft, name: string): void {
    leaveTextBox();
    this.undoing.remember(before, name);
  }

  private setDraft(draft: Draft): void {
    this.draft.set(draft);
    void this.refresh();
  }

  // ── Undo ──

  get undoName(): string { return this.undoing.undoName; }
  get redoName(): string { return this.undoing.redoName; }
  undo(): void { this.goTo(this.undoing.undo(this.draft())); }
  redo(): void { this.goTo(this.undoing.redo(this.draft())); }
  private goTo(draft: Draft | null): void { if (draft) this.setDraft(draft); }

  /** When the screen goes away, so Undo elsewhere cannot change a tone that is not in view. */
  forgetUndo(): void {
    this.beforeDrag = null;
    this.undoing.clear();
  }

  // ── Saved tones ──

  save(name: string): void {
    const { strengths, fancy } = this.tone(), person: NamedTone = { name, strengths, fancy };
    this.tones.set(savedWith(this.tones(), person));
    this.draft.set({ ...this.draft(), person });
  }
  forget({ name }: NamedTone): void { this.tones.set(savedWithout(this.tones(), name)); }

  // ── Text in ──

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
    void this.refresh(TYPING_PAUSE);
  }

  // ── Keeping up ──

  /** Runs the habits again. A newer change stops an older one, so a slow result never replaces a fresher one. */
  private async refresh(pause = 0): Promise<void> {
    if (!this.hasStarted) return;
    clearTimeout(this.waiting);
    this.running?.abort();
    const running = this.running = new AbortController();
    if (pause) await new Promise<void>(done => { this.waiting = setTimeout(done, pause); });
    if (running.signal.aborted) return;
    // Every habit is in the chain once, so its transform is its key.
    const run = await this.runner.run(toneSteps(this.tone()).map(step => ({ key: step.id, step })), this.text(), running.signal);
    if (running.signal.aborted) return;
    if ('problem' in run) { this.shownProblem.set(run.problem); return; }
    this.result.set(run.output);
    this.shownProblem.set(run.failure?.message ?? null);
  }
}

const isSame = (one: Draft, other: Draft): boolean =>
  one.person?.name === other.person?.name && one.tone.language === other.tone.language && one.tone.roll === other.tone.roll && soundsLike(one.tone, { name: '', ...other.tone })
  && (one.person === null || other.person === null || soundsLike(one.person, other.person));
