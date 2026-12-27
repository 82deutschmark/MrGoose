/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The state of the Tape screen: the shelf of examples, the transcript built from the one on the screen, somebody's own names
 *          and numbers, and where a text from another screen goes. The transcript is built again after every change; a build that is
 *          overtaken is dropped, and the last good one stays while there is a problem. Texts that come before the examples
 *          have loaded wait for them.
 * SRP/DRY check: Pass - TapeModel in TapeView.swift. Building and checking are the engine's, choosing and following tape-shelf.ts,
 *          the agent's own run tape-run.ts.
 */
import { Injectable, Injector, computed, effect, inject, signal, untracked } from '@angular/core';
import type { PastInHand, SwanTapeResult, TextScreen } from '../contracts';
import { SWAN_BRIDGE, SWAN_DOSSIER, SWAN_ENGINE } from '../desk/tokens';
import { copyText } from '../kit/copy';
import { kept } from '../kit/kept';
import { configOf, formWithFields, historyRow, mineOf, renumbered, sameMine, stepRow, type TapeForm, type TapeHistoryRow, type TapeMine, type TapeStepRow } from './tape-form';
import { runResult, withNewCall, type TapeRun } from './tape-run';
import { TapeShelf } from './tape-shelf';

/** Where a text from another screen goes. */
export const PLACES = ['Closing Prompt', "New Tool Step's Result", 'New Chat Message'] as const;
export type TapePlace = typeof PLACES[number];

@Injectable({ providedIn: 'root' })
export class TapeStore implements TextScreen {
  private readonly injector = inject(Injector);
  private readonly bridge = inject(SWAN_BRIDGE);
  private readonly engine = inject(SWAN_ENGINE);

  private readonly keptMine = kept<TapeMine | null>('tape.mine', null);
  private readonly keptPlace = kept<TapePlace>('tape.place', 'Closing Prompt');
  readonly historyOpen = kept('tape.historyOpen', true);
  readonly stepsOpen = kept('tape.stepsOpen', true);

  private readonly shelf = new TapeShelf(this.keptMine());
  /** Goes up with every change of the shelf, which is not a signal itself. */
  private readonly changes = signal(0);
  private readonly read = <Value>(value: (shelf: TapeShelf) => Value) => computed(() => { this.changes(); return value(this.shelf); });

  readonly form = this.read(shelf => shelf.form);
  readonly run = this.read(shelf => shelf.run);
  readonly picked = this.read(shelf => shelf.picked);
  readonly examples = this.read(shelf => shelf.examples);
  readonly hasWorlds = this.read(shelf => shelf.hasWorlds);
  readonly about = this.read(shelf => shelf.chosen?.about ?? '');
  readonly hasMine = this.read(shelf => shelf.kept !== null);
  /** The fields are what is kept already. */
  readonly isMine = this.read(({ form, kept: mine }) => !!form && !!mine && sameMine(mineOf(form), { ...mine, siblingChannelId: mine.siblingChannelId ?? '' }));
  readonly place = computed(() => PLACES.find(place => place === this.keptPlace()) ?? PLACES[0]);

  private readonly formats = signal<string[]>([]);
  readonly dialects = this.formats.asReadonly();
  private readonly built = signal<SwanTapeResult | null>(null);
  readonly result = this.built.asReadonly();
  private readonly trouble = signal<string | null>(null);
  readonly problem = this.trouble.asReadonly();
  private readonly newest = signal<string | null>(null);
  /** The row that has just been added, so that the form can show it. */
  readonly arrived = this.newest.asReadonly();

  /** Texts that came before the examples had loaded, each with the place chosen for it at the time. */
  private readonly waiting = signal<readonly { text: string; place: TapePlace }[]>([]);
  /** What the last attempt put in the closing prompt. */
  private readonly pulled = signal<string | null>(null);
  private starting: Promise<void> | null = null;
  private building: AbortController | null = null;

  readonly pullsByItself = true;
  /** Only the closing prompt is ever replaced. "" while texts go to another place, where nothing is. */
  readonly currentText = computed(() => this.place() === 'Closing Prompt' ? this.form()?.finalPrompt ?? '' : '');
  /** The other places always get one more, so nothing is added there unasked. */
  readonly isUntouched = computed(() => {
    if (this.place() !== 'Closing Prompt' || this.run()) return false;
    const now = this.form()?.finalPrompt ?? this.waiting().filter(item => item.place === 'Closing Prompt').at(-1)?.text ?? '';
    // The example's own prompt is nothing anybody typed.
    return now === '' || now === this.pulled() || now === this.shelf.startForm?.finalPrompt;
  });

  constructor() {
    // What was not touched follows the dossier.
    effect(() => {
      const worlds = this.injector.get(SWAN_DOSSIER).worlds();
      untracked(() => this.change(shelf => shelf.know(worlds)));
    });
  }

  /** Loads the examples once. After a failure the next call tries again. */
  start(): Promise<void> {
    return this.starting ??= this.load().then(isLoaded => { if (!isLoaded) this.starting = null; });
  }

  private async load(): Promise<boolean> {
    const catalog = await this.engine.tapeCatalog();
    if ('problem' in catalog) { this.trouble.set(catalog.problem); return false; }
    this.trouble.set(null);
    this.formats.set(catalog.dialects);
    const waiting = this.waiting();
    this.change(shelf => {
      shelf.know(this.injector.get(SWAN_DOSSIER).worlds());
      shelf.open(catalog.presets);
      // A text that is already waiting needs an example with the place chosen for it.
      const first = waiting.length ? shelf.examples.find(example => example.kind !== 'run') : shelf.examples[0];
      if (first) shelf.choose(first.id);
    });
    this.waiting.set([]);
    for (const item of waiting) this.put(item.text, item.place);
    return true;
  }

  // ── The form ──

  choose(example: string): void { this.change(shelf => shelf.choose(example)); }
  reset(): void { this.change(shelf => shelf.reset()); }
  setPlace(place: string): void { this.keptPlace.set(PLACES.find(one => one === place) ?? PLACES[0]); }

  edit(change: Partial<TapeForm>): void { this.change(shelf => { if (shelf.form) shelf.setForm({ ...shelf.form, ...change }); }); }
  editRun(change: (run: TapeRun) => TapeRun): void { this.change(shelf => { if (shelf.run) shelf.setRun(change(shelf.run)); }); }
  editHistory(id: string, change: Partial<TapeHistoryRow>): void {
    const form = this.shelf.form;
    if (form) this.edit({ history: form.history.map(entry => entry.id === id ? { ...entry, ...change } : entry) });
  }
  editStep(id: string, change: Partial<TapeStepRow>): void {
    const form = this.shelf.form;
    if (form) this.edit({ toolSteps: form.toolSteps.map(step => step.id === id ? { ...step, ...change } : step) });
  }
  removeHistory(id: string): void { this.edit({ history: this.shelf.form?.history.filter(entry => entry.id !== id) }); }
  removeStep(id: string): void { this.edit({ toolSteps: this.shelf.form?.toolSteps.filter(step => step.id !== id) }); }

  addHistory(message?: string): void {
    const entry = historyRow(message);
    this.edit({ history: [...this.shelf.form?.history ?? [], entry] });
    this.newest.set(entry.id);
  }
  addStep(result?: string): void {
    const step = stepRow(this.shelf.form?.dialect ?? '', result);
    this.edit({ toolSteps: [...this.shelf.form?.toolSteps ?? [], step] });
    this.newest.set(step.id);
  }
  /** Of the agent's own run. */
  addCall(output?: string): void {
    if (!this.shelf.run) return;
    const { run, id } = withNewCall(this.shelf.run, output);
    this.editRun(() => run);
    this.newest.set(id);
  }
  showedArrived(): void { this.newest.set(null); }

  // ── Names and numbers ──

  /** Every OpenClaw example starts with these from now on. */
  keepMine(): void { if (this.shelf.form) this.changeMine(mineOf(this.shelf.form)); }
  forgetMine(): void {
    this.changeMine(null);
    this.change(shelf => { if (shelf.form && shelf.startForm) shelf.setForm(formWithFields(shelf.form, shelf.startForm)); });
  }
  private changeMine(mine: TapeMine | null): void {
    this.change(shelf => shelf.keep(mine));
    this.keptMine.set(mine);
  }

  async newIds(): Promise<void> {
    const form = this.shelf.form;
    if (!form) return;
    const fresh = await this.engine.tapeNewIds(configOf(form));
    if ('problem' in fresh) { this.trouble.set(fresh.problem); return; }
    // Into the form as it is by now, which may have been typed in meanwhile.
    this.change(shelf => { if (shelf.form) shelf.setForm(renumbered(shelf.form, fresh)); });
  }

  // ── The transcript ──

  private change(work: (shelf: TapeShelf) => void): void {
    const before = this.shelf.text;
    work(this.shelf);
    this.changes.update(count => count + 1);
    if (this.shelf.text !== before) void this.build();
  }

  private async build(): Promise<void> {
    this.building?.abort();
    this.building = null;
    const { run, form } = this.shelf;
    if (run) {
      this.built.set(runResult(run));
      this.trouble.set(null);
    }
    if (!form) return;
    const building = this.building = new AbortController();
    const result = await this.engine.tapeBuild(configOf(form), building.signal);
    if (building.signal.aborted) return;
    if ('problem' in result) { this.trouble.set(result.problem); return; }
    this.built.set(result);
    this.trouble.set(null);
  }

  async copy(text: string): Promise<void> {
    if (!await copyText(text)) this.trouble.set('Windows refused the clipboard. Try again.');
  }

  /** `isJson`: the text is the JSON of a run. */
  async save(text: string, isJson: boolean): Promise<void> {
    const { name, extension } = fileFor(this.shelf.form, isJson);
    const answer = await this.bridge.files.saveText({ title: 'Save the transcript as a file', name: `${name}.${extension}`, text, kinds: [{ name: extension.toUpperCase(), extensions: [extension] }] });
    if ('problem' in answer) this.trouble.set(answer.problem);
  }

  // ── Texts from other screens ──

  takeText(text: string): void {
    if (this.place() === 'Closing Prompt') this.pulled.set(null);
    this.take(text);
  }

  takePast(past: PastInHand): void {
    if (!past.field) return;
    this.take(past.field.text);
    if (this.place() === 'Closing Prompt') this.pulled.set(past.field.text);
  }

  private take(text: string): void {
    const place = this.place();
    if (this.shelf.text) this.put(text, place);
    else this.waiting.update(all => [...all, { text, place }]);
  }

  private put(text: string, place: TapePlace): void {
    // A run has none of these places, so there the text is what one more call gives back.
    if (this.shelf.run) this.addCall(text);
    else if (place === 'Closing Prompt') this.edit({ finalPrompt: text });
    else if (place === 'New Chat Message') this.addHistory(text);
    else this.addStep(text);
  }
}

/** The Messages API format is one JSON file; the others are one record per line. */
export function fileFor(form: TapeForm | null, isJson: boolean): { name: string; extension: string } {
  if (!form) return { name: 'tape-run', extension: isJson ? 'json' : 'txt' };
  const channel = form.channelName.replace(/[^\p{L}\p{N}_-]+/gu, '') || 'channel';
  return { name: `tape-${form.dialect}-${channel}`, extension: form.dialect === 'api' ? 'json' : 'jsonl' };
}
