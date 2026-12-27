/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Preset menu of Tape, and what was typed in each of its examples, so choosing another one and coming back loses nothing.
 *          An example is the agent's own run in a world of the dossier, or an OpenClaw example, as it comes or set in a world. The
 *          shelf decides what happens to a text when another example is chosen, when somebody keeps their own names, and when the
 *          dossier changes. Ported from TapeExample, TapeText and TapeShelf in TapeWorld.swift.
 * SRP/DRY check: Pass - choosing and keeping only, without Angular, so it can be tested. The Tape store shows it.
 */
import type { TapePreset, World } from '../contracts';
import { filled } from './tape-fill';
import { followForm, formOf, formWith, type TapeForm, type TapeMine } from './tape-form';
import type { TapeRun } from './tape-run';
import { exampleRun } from './tape-run-example';
import { pickWorlds, type TapeWorld } from './tape-world';

/** What is on the screen: an OpenClaw transcript's form, or a run. */
export type TapeText = { kind: 'claw'; form: TapeForm } | { kind: 'run'; run: TapeRun };

export type ExampleKind = 'run' | 'world' | 'plain';
export const KIND_TITLES: readonly (readonly [ExampleKind, string])[] = [['run', 'White box runs'], ['world', 'OpenClaw, set in your worlds'], ['plain', 'OpenClaw']];

interface Preset { id: string; label: string; description: string; form: TapeForm; }
const FILLED_IN = 'The Arena puts names in place of the {{markers}}.';

/** One entry of the menu. `preset` is null for a run, `world` for an OpenClaw example as it comes. */
export class TapeExample {
  constructor(readonly preset: Preset | null, readonly world: TapeWorld | null) {}

  get kind(): ExampleKind { return !this.preset ? 'run' : this.world ? 'world' : 'plain'; }
  get id(): string { return [this.world?.id, this.preset?.id ?? 'run'].filter(part => part !== undefined).join('/'); }
  get label(): string { return [this.world?.short, this.preset?.label ?? "The agent's own run"].filter(part => part !== undefined).join(': '); }
  get about(): string {
    const { preset, world } = this;
    if (!world) return preset?.description ?? '';
    return preset ? `${preset.description} Filled in from ${world.title} in your Dossier. ${FILLED_IN}`
      : `What the agent itself does in ${world.title}, one tool call after another. The records are made up. ${FILLED_IN}`;
  }

  /** As it starts, with somebody's own names in it if they keep any. A run has only its world's. */
  start(own: TapeMine | null): TapeText {
    const { preset, world } = this;
    if (!preset) return { kind: 'run', run: exampleRun(world!) };   // an example has at least one of the two
    return { kind: 'claw', form: world ? filled(world, preset.form, own) : own ? formWith(preset.form, own) : preset.form };
  }
}

/** The same, whatever order the fields are in. A field that is undefined counts as missing. */
function isEqual(one: unknown, other: unknown): boolean {
  if (one === other) return true;
  if (typeof one !== 'object' || typeof other !== 'object' || !one || !other || Array.isArray(one) !== Array.isArray(other)) return false;
  const left = one as Record<string, unknown>, right = other as Record<string, unknown>;
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].every(key => isEqual(left[key], right[key]));
}

/** Goes from one version of an example to another. A run that was changed stays as it is. */
function followed(text: TapeText, from: TapeText, to: TapeText): TapeText {
  if (text.kind === 'claw' && from.kind === 'claw' && to.kind === 'claw') return { kind: 'claw', form: followForm(text.form, from.form, to.form) };
  return isEqual(text, from) ? to : text;
}

/** In the order of the menu. The OpenClaw examples are always there as they come. */
function examplesOf(presets: Preset[], worlds: TapeWorld[]): TapeExample[] {
  return [
    ...worlds.map(world => new TapeExample(null, world)),
    ...worlds.flatMap(world => presets.map(preset => new TapeExample(preset, world))),
    ...presets.map(preset => new TapeExample(preset, null)),
  ];
}

export class TapeShelf {
  private presets: Preset[] = [];
  private worlds: TapeWorld[] = [];
  private offered: TapeExample[] = [];
  /** Examples with changes in them whose world is no longer offered. */
  private held: TapeExample[] = [];
  /** The texts of the examples that are not on the screen. */
  private readonly drafts = new Map<string, TapeText>();
  private pickedId = '';
  private now: TapeText | null = null;

  /** `kept`: somebody's own names and numbers, which every OpenClaw example starts with. */
  constructor(private mine: TapeMine | null = null) {}

  get picked(): string { return this.pickedId; }
  get text(): TapeText | null { return this.now; }
  get kept(): TapeMine | null { return this.mine; }
  get examples(): TapeExample[] { return [...this.offered, ...this.held]; }
  get chosen(): TapeExample | null { return this.examples.find(example => example.id === this.pickedId) ?? null; }
  get hasWorlds(): boolean { return this.worlds.length > 0; }
  /** Only one of these two is there at a time. */
  get form(): TapeForm | null { return this.now?.kind === 'claw' ? this.now.form : null; }
  get run(): TapeRun | null { return this.now?.kind === 'run' ? this.now.run : null; }
  /** The chosen OpenClaw example as it starts. */
  get startForm(): TapeForm | null {
    const start = this.chosen?.preset ? this.chosen.start(this.mine) : null;
    return start?.kind === 'claw' ? start.form : null;
  }

  /** Setting the kind that is not there, as a field may do a moment late, does nothing. */
  setForm(form: TapeForm): void { if (this.now?.kind === 'claw') this.now = { kind: 'claw', form }; }
  setRun(run: TapeRun): void { if (this.now?.kind === 'run') this.now = { kind: 'run', run }; }

  /** The engine's examples have loaded. */
  open(presets: TapePreset[]): void {
    this.presets = presets.map(({ id, label, description, config }) => ({ id, label, description, form: formOf(config) }));
    this.offered = examplesOf(this.presets, this.worlds);
  }

  choose(id: string): void {
    const example = this.examples.find(one => one.id === id);
    if (id === this.pickedId || !example) return;
    this.putAway();
    this.pickedId = id;
    this.now = this.takeOut(id) ?? example.start(this.mine);
  }

  /** The chosen example afresh. */
  reset(): void { this.now = this.chosen?.start(this.mine) ?? null; }

  /** Keeps these as somebody's own, or none. The examples' own texts follow, so their mentions still match the fields. */
  keep(mine: TapeMine | null): void {
    this.putAway();
    for (const example of this.examples) {
      const draft = this.drafts.get(example.id);
      if (draft) this.drafts.set(example.id, followed(draft, example.start(this.mine), example.start(mine)));
    }
    this.mine = mine;
    this.now = this.takeOut(this.pickedId);
  }

  /** The dossier changed. What was not touched follows it. */
  know(dossier: readonly World[]): void {
    const found = pickWorlds(dossier);
    if (isEqual(found, this.worlds)) return;
    const before = this.examples;
    this.putAway();
    this.worlds = found;
    this.offered = examplesOf(this.presets, found);
    this.held = [];
    let shown: { id: string; text: TapeText } | null = null;
    for (const example of before) {
      const draft = this.takeOut(example.id);
      if (!draft) continue;
      const next = this.movedOn(example, draft);
      if (!next) {
        this.held.push(example);
        this.drafts.set(example.id, draft);
      } else if (next.id === example.id) this.drafts.set(next.id, next.text);
      // Only the one on the screen goes to another world. An untouched one elsewhere has nothing to keep.
      else if (example.id === this.pickedId) shown = next;
    }
    if (shown) this.pickedId = shown.id;
    this.now = this.takeOut(this.pickedId) ?? shown?.text ?? null;
  }

  /** Where a text goes when the dossier changes. null means it is best left alone: its world is no longer offered, and it has
   *  changes among that world's markers, which another world does not have. */
  private movedOn(example: TapeExample, text: TapeText): { id: string; text: TapeText } | null {
    const start = example.start(this.mine), same = this.offered.find(one => one.id === example.id);
    if (!same && !isEqual(text, start)) return null;
    const next = same ?? this.offered.find(one => one.preset?.id === example.preset?.id) ?? this.offered[0];
    return next ? { id: next.id, text: followed(text, start, next.start(this.mine)) } : null;
  }

  private putAway(): void { if (this.now) this.drafts.set(this.pickedId, this.now); }
  private takeOut(id: string): TapeText | null {
    const text = this.drafts.get(id) ?? null;
    this.drafts.delete(id);
    return text;
  }
}
