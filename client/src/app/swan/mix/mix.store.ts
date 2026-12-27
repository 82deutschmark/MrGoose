/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: State behind the Mix screen: one message, the words set by hand, the mix the slider deals out over the rest, the mixed text,
 *          and the mixes saved by name. All of it is remembered between starts.
 * SRP/DRY check: Pass - MixModel.swift. Which words change is mixer.ts, changing them is mix-runner.ts, the names are
 *          board/board.store.ts, and the chain that can be borrowed is the Transform store's.
 */
import { Injectable, computed, inject, signal } from '@angular/core';
import type { PastInHand, TextScreen, Transform } from '../contracts';
import { BoardFilter } from '../board/board-filter';
import type { BoardOwner } from '../board/board-owner';
import { BoardStore } from '../board/board.store';
import { savedWith, savedWithout } from '../board/saved-names';
import { type CanUndo, leaveTextBox } from '../board/screen-undo';
import { EXAMPLE_TEXT } from '../desk/screens';
import { SWAN_ENGINE } from '../desk/tokens';
import { kept } from '../kit/kept';
import { UndoStack } from '../kit/undo-stack';
import { TransformStore } from '../transform/transform.store';
import { type MixWord, wordsIn } from './message-words';
import { type MixChange, type MixPlace, MixRunner } from './mix-runner';
import { type Look, type Looks, type Mix, NO_MIX, PLAIN, carry, entriesOf, isSameLook, looksFor } from './mixer';

/** Everything a click can change. What Undo brings back, and what is remembered between starts. */
interface Draft { byHand: Looks; mix: Mix; shuffles: number; }
/** With the words its numbers belong to, because more may have been typed since. */
interface Snapshot { draft: Draft; words: readonly MixWord[]; }
export interface SavedMix { name: string; mix: Mix; }

const TYPING_PAUSE = 60;
/** A drag of the slider is over once it rests this long. */
const SLIDER_REST = 600;
const NO_WORDS: ReadonlySet<number> = new Set();

@Injectable({ providedIn: 'root' })
export class MixStore implements TextScreen, BoardOwner, CanUndo {
  private readonly board = inject(BoardStore);
  private readonly transform = inject(TransformStore);
  private readonly runner = new MixRunner(inject(SWAN_ENGINE));
  private readonly undoing = new UndoStack<Snapshot>();

  private readonly text = kept<string>('mix.text', EXAMPLE_TEXT);
  private readonly draft = kept<Draft>('mix.draft', { byHand: {}, mix: NO_MIX, shuffles: 0 });
  private readonly mixes = kept<SavedMix[]>('mix.saved', []);
  private readonly found = signal<readonly MixWord[]>(wordsIn(this.text()));
  private readonly litWords = signal<ReadonlySet<number>>(NO_WORDS);
  /** What the slider gave the words that are not set by hand. */
  private readonly dealt = signal<Looks>({});
  private readonly made = signal<{ output: string; changes: MixChange[] }>({ output: '', changes: [] });
  private readonly shownProblem = signal<string | null>(null);
  /** What the last past attempt put in the box, to tell it from typed text. The example was not typed either. */
  private readonly pulled = signal<string | null>(this.text.wasSaved() ? null : EXAMPLE_TEXT);

  private hasStarted = false;
  /** From before the slider moved or typing in a setting began, so the whole edit is one Undo. */
  private edit: { before: Snapshot; name: string } | null = null;
  private resting: ReturnType<typeof setTimeout> | undefined;
  private waiting: ReturnType<typeof setTimeout> | undefined;
  private running: AbortController | null = null;

  readonly filter = new BoardFilter(this.board);
  readonly input = computed(() => this.text());
  readonly words = this.found.asReadonly();
  /** The words the next click on a name works on, by number. Empty while The Rest is lit. */
  readonly lit = this.litWords.asReadonly();
  readonly byHand = computed(() => this.draft().byHand);
  readonly mix = computed(() => this.draft().mix);
  readonly saved = computed(() => this.mixes());
  readonly output = computed(() => this.made().output);
  readonly changes = computed(() => this.made().changes);
  readonly problem = computed(() => this.shownProblem() ?? this.board.problem());

  /** The names are read once; a look with a name that is gone since the last start is dropped. */
  async start(): Promise<void> {
    await this.transform.start();
    if (this.hasStarted || !this.board.isReady()) return;
    this.hasStarted = true;
    const { byHand, mix, shuffles } = this.draft(), words = this.found().length;
    this.setDraft({
      byHand: Object.fromEntries(entriesOf(byHand).filter(([word, look]) => word < words && this.board.isKnown(look))),
      mix: { ...mix, looks: mix.looks.filter(look => this.board.isKnown(look)) }, shuffles,
    });
    this.filter.search();
  }

  // ── Lighting ──

  /** Lights every word these places touch. A place without length is where a click put the caret. */
  light(places: readonly MixPlace[], adding = false): void {
    const words = this.found(), touched = new Set(adding ? this.litWords() : []);
    for (const { start, length } of places) {
      if (length > 0) words.forEach((word, index) => { if (word.start < start + length && start < word.start + word.text.length) touched.add(index); });
      else {
        // The last one, so between two words it is the one that starts there.
        const at = words.reduce((last, word, index) => (word.start <= start && start <= word.start + word.text.length ? index : last), -1);
        if (at >= 0) touched.add(at);
      }
    }
    this.lightWords(touched);
  }
  lightRest(): void { this.lightWords(NO_WORDS); }

  private lightWords(words: ReadonlySet<number>): void {
    const now = this.litWords();
    if (words.size === now.size && [...words].every(word => now.has(word))) return;
    this.closeSetting();   // the setting's box now belongs to other words
    this.litWords.set(words);
  }

  // ── The words that are lit ──

  private lookOf(word: number): Look | undefined { return this.byHand()[word] ?? this.dealt()[word]; }

  /** The look the lit words share. Null when they differ, have none, or no word is lit. */
  readonly litLook = computed((): Look | null => {
    const looks = [...this.litWords()].map(word => this.lookOf(word)), first = looks[0];
    return first && looks.every(look => look && isSameLook(look, first)) ? first : null;
  });
  readonly litIsByHand = computed(() => [...this.litWords()].some(word => this.byHand()[word] !== undefined));

  keepPlain(): void { this.change('Keep Plain', draft => this.withLit(draft, () => PLAIN)); }
  /** Back to whatever the slider says. */
  letGo(): void { this.change('Let Go', draft => this.withLit(draft, () => undefined)); }

  /** Gives the lit words, or The Rest, the whole chain that is on the Transform screen now. */
  useChain(): void {
    const chain: Look = this.transform.steps().map(({ step }) => step);
    if (!this.board.isKnown(chain)) return;
    this.change('Use Chain', draft => {
      if (this.litWords().size) return this.withLit(draft, () => chain);
      return draft.mix.looks.some(look => isSameLook(look, chain)) ? draft : withLooks(draft, [...draft.mix.looks, chain]);
    });
  }

  private withLit(draft: Draft, lookFor: (word: number) => Look | undefined): Draft {
    const byHand = Object.fromEntries(entriesOf(draft.byHand).filter(([word]) => !this.litWords().has(word)));
    for (const word of this.litWords()) {
      const look = lookFor(word);
      if (look) byHand[word] = look;
    }
    return { ...draft, byHand };
  }

  // ── The rest ──

  /** How many words the slider may change, and how many it does. */
  readonly counts = computed(() => {
    const byHand = this.byHand(), free = this.found().filter((word, index) => !word.isKept && byHand[index] === undefined).length;
    return { changed: Math.min(entriesOf(this.dealt()).length, free), free };
  });

  setAmount(amount: number): void {
    const next = Math.min(Math.max(amount, 0), 1);
    if (next === this.mix().amount) return;
    this.adjust('Change Amount', draft => ({ ...draft, mix: { ...draft.mix, amount: next } }));
    this.resting = setTimeout(() => this.closeSetting(), SLIDER_REST);
  }
  setJoins(joins: boolean): void { this.change('Join Neighbours', draft => ({ ...draft, mix: { ...draft.mix, joins } })); }
  remove(look: Look): void { this.change('Remove Name', draft => withLooks(draft, draft.mix.looks.filter(one => !isSameLook(one, look)))); }
  /** Other words, same mix. */
  shuffle(): void { if (this.mix().looks.length) this.change('Shuffle', draft => ({ ...draft, shuffles: draft.shuffles + 1 })); }
  /** Every word plain again and nothing in The Rest. The message and the saved mixes stay. */
  clear(): void { this.change('Clear Mix', draft => ({ ...withLooks(draft, []), byHand: {} })); }

  // ── A name's own setting ──

  /** The setting of the last step in the look that was picked last, if it has one. */
  readonly setting = computed((): { param: NonNullable<Transform['param']>; value: string } | null => {
    const step = (this.litWords().size ? this.litLook() : this.mix().looks.at(-1))?.at(-1), param = step && this.board.names().get(step.id)?.param;
    return param ? { param, value: step.param ?? param.default } : null;
  });

  setParam(value: string): void {
    if (!this.setting()) return;
    const isWords = this.litWords().size > 0, look = isWords ? this.litLook() : this.mix().looks.at(-1);
    if (!look) return;
    const next: Look = [...look.slice(0, -1), { ...look.at(-1)!, param: value }];
    this.adjust('Change Setting', draft => (isWords ? this.withLit(draft, () => next) : withLooks(draft, [...draft.mix.looks.slice(0, -1), next])));
  }

  // ── Saved mixes ──

  /** What Save Mix saves: The Rest, or when that is empty, the names given by hand and the share of the words they changed. */
  private readonly worthSaving = computed((): Mix | null => {
    const mix = this.mix(), byHand = this.byHand();
    if (mix.looks.length) return mix;
    const used = entriesOf(byHand).map(([, look]) => look).filter(look => look.length);
    if (!used.length) return null;
    // Kept words count only when they were changed, because the slider will not take them in the next message either.
    const all = this.found().filter((word, index) => !word.isKept || byHand[index]?.length).length;
    return { ...mix, looks: used.filter((look, index) => used.findIndex(one => isSameLook(one, look)) === index), amount: used.length / Math.max(all, used.length) };
  });
  readonly canSave = computed(() => this.worthSaving() !== null);
  /** What Save Mix offers as a name, such as "Cyrillic + Greek, 40%". */
  readonly suggestedName = computed(() => {
    const mix = this.worthSaving();
    if (!mix) return '';
    const more = mix.looks.length > 3 ? ` and ${mix.looks.length - 3} more` : '';
    return `${mix.looks.slice(0, 3).map(look => this.nameOf(look)).join(' + ')}${more}, ${Math.round(mix.amount * 100)}%`;
  });

  save(name: string): void {
    const mix = this.worthSaving(), trimmed = name.trim();
    if (mix && trimmed) this.mixes.set(savedWith(this.mixes(), { name: trimmed, mix }));
  }
  use({ mix }: SavedMix): void { this.change('Use Mix', draft => ({ ...draft, mix: { ...mix, looks: mix.looks.filter(look => this.board.isKnown(look)) } })); }
  forget({ name }: SavedMix): void { this.mixes.set(savedWithout(this.mixes(), name)); }

  /** How a look is called on screen, such as "Cyrillic" or "Greek > reverse". */
  nameOf(look: Look): string { return look.map(step => this.board.labelOf(step)).join(' > '); }
  /** Its first name's group, for the emoji. */
  groupOf(look: Look): string { return this.board.groupOf(look[0]); }

  // ── The board ──

  readonly groups = this.board.groups;
  /** The names in use by whatever is lit. */
  readonly current = computed<ReadonlySet<string>>(() => {
    const words = this.litWords(), looks = words.size ? [...words].map(word => this.lookOf(word) ?? PLAIN) : this.mix().looks;
    return new Set(looks.flat().map(step => step.id));
  });
  readonly firstMatch = computed(() => {
    const matches = this.filter.matches();
    return (matches && this.groups().flatMap(group => group.names).find(name => matches.has(name.id))?.id) ?? null;
  });
  isFaint(id: string): boolean { return this.filter.misses(id); }

  /** Gives the lit words this name. With The Rest lit it adds the name there, or takes it out again. `adding` puts the name after what
   *  is there already, as another step. */
  pick(id: string, adding: boolean): void {
    if (!this.board.names().has(id)) return;
    const newest = this.mix().looks.at(-1);
    /** Just this name, whatever its setting. */
    const isOnly = (look: Look) => look.length === 1 && look[0].id === id;
    if (this.litWords().size) {
      this.change(adding ? 'Add Step' : 'Set Words', draft => this.withLit(draft, word => {
        const now = this.lookOf(word) ?? PLAIN;
        return adding ? [...now, { id }] : isOnly(now) ? now : [{ id }];
      }));
    } else if (adding && newest) {
      const longer: Look = [...newest, { id }];
      this.change('Add Step', draft => {
        const others = draft.mix.looks.slice(0, -1);
        return withLooks(draft, others.some(look => isSameLook(look, longer)) ? others : [...others, longer]);
      });
    } else if (this.mix().looks.some(isOnly)) this.change('Remove Name', draft => withLooks(draft, draft.mix.looks.filter(look => !isOnly(look))));
    else this.change('Add Name', draft => withLooks(draft, [...draft.mix.looks, [{ id }]]));
  }

  async pickFirstMatch(adding: boolean): Promise<void> {
    const first = await this.filter.isSettled() ? this.firstMatch() : null;
    if (first) this.pick(first, adding);
  }

  // ── Changing and Undo ──

  /** One click, and so one Undo. A click that changes nothing leaves no Undo behind. */
  private change(name: string, edit: (draft: Draft) => Draft): void {
    const next = edit(this.draft());
    if (JSON.stringify(next) === JSON.stringify(this.draft())) return;
    this.closeSetting();
    leaveTextBox();
    this.undoing.remember(this.snapshot(), name);
    this.setDraft(next);
  }

  /** One moment of dragging or typing. All of it together is one Undo. */
  private adjust(name: string, edit: (draft: Draft) => Draft): void {
    clearTimeout(this.resting);
    if (this.edit?.name !== name) {
      this.closeSetting();
      leaveTextBox();
      this.edit = { before: this.snapshot(), name };
    }
    this.setDraft(edit(this.draft()));
  }

  /** Dragging the slider or typing in a setting is over: it becomes one Undo. */
  closeSetting(): void {
    clearTimeout(this.resting);
    if (this.edit) this.undoing.remember(this.edit.before, this.edit.name);
    this.edit = null;
  }

  private snapshot(): Snapshot { return { draft: this.draft(), words: this.found() }; }
  private setDraft(draft: Draft): void {
    this.draft.set(draft);
    void this.refresh();
  }

  get undoName(): string { return this.edit?.name ?? this.undoing.undoName; }
  get redoName(): string { return this.undoing.redoName; }
  undo(): void {
    this.closeSetting();
    this.goTo(this.undoing.undo(this.snapshot()));
  }
  redo(): void {
    this.closeSetting();
    this.goTo(this.undoing.redo(this.snapshot()));
  }
  private goTo(old: Snapshot | null): void {
    if (old) this.setDraft({ ...old.draft, byHand: carry(old.draft.byHand, old.words, this.found()) });
  }

  /** When the screen goes away, so Undo elsewhere cannot change a mix that is not in view. */
  forgetUndo(): void {
    clearTimeout(this.resting);
    this.edit = null;
    this.undoing.clear();
  }

  // ── Text in ──

  readonly pullsByItself = true;
  readonly currentText = this.input;
  readonly isUntouched = computed(() => this.text() === '' || this.text() === this.pulled());

  /** Sent here on purpose, so a newer attempt must not replace it. */
  takeText(text: string): void {
    this.pulled.set(null);
    this.fill(text);
  }
  takePast(past: PastInHand): void {
    if (!past.field) return;
    this.pulled.set(past.field.text);
    this.fill(past.field.text);
  }

  /** Another message. The words that were picked belonged to the old one; blanking it first lets go of them. */
  private fill(text: string): void {
    if (text === this.text()) return;
    this.setInput('');
    this.setInput(text);
    this.lightRest();
  }

  /** What belongs to the words moves along with them. */
  setInput(text: string): void {
    const old = this.found(), now = wordsIn(text), draft = this.draft();
    this.text.set(text);
    this.found.set(now);
    if (this.litWords().size) this.litWords.set(new Set(entriesOf(carry(Object.fromEntries([...this.litWords()].map(word => [word, PLAIN])), old, now)).map(([word]) => word)));
    this.dealt.set(carry(this.dealt(), old, now));
    this.draft.set({ ...draft, byHand: carry(draft.byHand, old, now) });
    void this.refresh(TYPING_PAUSE);
  }

  // ── Keeping up ──

  /** Mixes again. A newer change stops an older one, so a slow result never replaces a fresher one. */
  private async refresh(pause = 0): Promise<void> {
    if (!this.hasStarted) return;
    clearTimeout(this.waiting);
    this.running?.abort();
    const running = this.running = new AbortController();
    if (pause) await new Promise<void>(done => { this.waiting = setTimeout(done, pause); });
    if (running.signal.aborted) return;
    const { byHand, mix, shuffles } = this.draft(), words = this.found(), looks = looksFor(words, byHand, mix, shuffles);
    this.dealt.set(Object.fromEntries(entriesOf(looks).filter(([word]) => byHand[word] === undefined)));
    const mixed = await this.runner.mixed({ text: this.text(), words, looks, joins: mix.joins, byHand }, running.signal);
    if (running.signal.aborted) return;
    if ('problem' in mixed) { this.shownProblem.set(mixed.problem); return; }
    this.made.set({ output: mixed.output, changes: mixed.changes });
    this.shownProblem.set(mixed.reason === null ? null : `${mixed.failed} ${mixed.failed === 1 ? 'piece' : 'pieces'} stayed plain: ${mixed.reason}`);
  }
}

const withLooks = (draft: Draft, looks: Look[]): Draft => ({ ...draft, mix: { ...draft.mix, looks } });
