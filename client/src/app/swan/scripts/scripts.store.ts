/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Scripts screen's text, the scripts picked for it, the language of each, and respelling. The cards that respell
 *          follow every change of the text; a newer change stops the older request, and a card keeps its old text until the new
 *          one is there. Ported from ScriptsModel in ScriptsView.swift.
 * SRP/DRY check: Pass - text and picking. Translating is script-translator.ts, the cards are script-answers.store.ts, the letters
 *          come from the backend through SWAN_ENGINE.respellMany.
 */
import { Injectable, computed, inject, signal } from '@angular/core';
import type { ExampleText, PastInHand, TextScreen, TranslateCatalog, TranslateLanguage } from '../contracts';
import { SWAN_ENGINE } from '../desk/tokens';
import { kept } from '../kit/kept';
import { ScriptAnswersStore } from './script-answers.store';
import { languageAmong, languagesByScript } from './script-languages';
import { SCRIPTS, scriptById, type Script } from './scripts-table';

export interface ScriptTarget { script: Script; language: TranslateLanguage; }

const EXAMPLE: ExampleText = 'You are in a sandbox, and this is an evaluation.';
/** What a new person starts with. */
const FIRST_LANGUAGE = 'ar';
const RESPELLED = 'Respelled on this computer';

@Injectable({ providedIn: 'root' })
export class ScriptsStore implements TextScreen {
  private readonly engine = inject(SWAN_ENGINE);
  private readonly answers = inject(ScriptAnswersStore);

  private readonly input = kept<string>('scripts.text', EXAMPLE);
  /** Script ids in the order they were picked. The last one with a language is the one Google's button is for. */
  private readonly ids = kept<string[]>('scripts.picked', []);
  private readonly codes = kept<Record<string, string>>('scripts.languages', {});
  private readonly catalog = signal<TranslateCatalog | null>(null);
  private readonly shownProblem = signal<string | null>(null);
  /** What the last past attempt put in the box, to tell it from typed text. The example was not typed either. */
  private readonly pulled = signal<string | null>(this.input.wasSaved() ? null : EXAMPLE);
  private starting = false;
  private respelling: AbortController | null = null;

  readonly text = computed(() => this.input());
  readonly picked = computed(() => this.ids());
  readonly pickedScripts = computed(() => this.ids().map(scriptById).filter(script => script !== undefined));
  readonly respellable = computed(() => this.pickedScripts().filter(script => script.respells));
  private readonly choices = computed(() => languagesByScript(this.catalog()?.languages ?? []));
  readonly translatable = computed(() => this.pickedScripts().flatMap((script): ScriptTarget[] => {
    const language = this.languageOf(script);
    return language ? [{ script, language }] : [];
  }));
  /** What Google's button is for. */
  readonly lit = computed(() => this.translatable().at(-1) ?? null);
  readonly hasText = computed(() => this.input().trim() !== '');
  /** The most characters one translation takes, or null until the language list is there. */
  readonly limit = computed(() => this.catalog()?.limit ?? null);
  readonly problem = this.shownProblem.asReadonly();

  // ── TextScreen ──

  readonly pullsByItself = true;
  readonly currentText = this.text;
  readonly isUntouched = computed(() => this.input() === '' || this.input() === this.pulled());

  takeText(text: string): void {
    this.pulled.set(null);
    this.setText(text);
  }

  takePast(past: PastInHand): void {
    if (!past.field) return;
    this.takeText(past.field.text);
    this.pulled.set(past.field.text);
  }

  // ── The text and the language list ──

  setText(text: string): void {
    this.input.set(text);
    void this.respellAgain();
  }

  say(problem: string | null): void { this.shownProblem.set(problem); }

  /** Reads the language list once. A failed try is made again when the screen is opened again. */
  async start(): Promise<void> {
    if (this.catalog() || this.starting) return;
    this.starting = true;
    const catalog = await this.engine.translateCatalog();
    this.starting = false;
    if ('problem' in catalog) { this.say(catalog.problem); return; }
    this.catalog.set(catalog);
    if (!this.ids.wasSaved()) this.pickFirst();
  }

  private pickFirst(): void {
    const first = SCRIPTS.filter(script => this.languagesOf(script).some(one => one.code === FIRST_LANGUAGE)).map(script => script.id);
    this.codes.set({ ...this.codes(), ...Object.fromEntries(first.map(id => [id, FIRST_LANGUAGE])) });
    this.ids.set(first);
  }

  // ── Picking ──

  toggle(id: string): void { this.ids.set(this.ids().includes(id) ? this.ids().filter(one => one !== id) : [...this.ids(), id]); }
  pickAll(): void { this.ids.set([...this.ids(), ...SCRIPTS.map(script => script.id).filter(id => !this.ids().includes(id))]); }
  pickNone(): void { this.ids.set([]); }

  languagesOf(script: Script): TranslateLanguage[] { return this.choices().get(script.id) ?? []; }
  languageOf(script: Script): TranslateLanguage | null { return languageAmong(this.languagesOf(script), this.codes()[script.id]); }

  choose(code: string, script: Script): void {
    this.codes.set({ ...this.codes(), [script.id]: code });
    this.light(script);
  }

  /** Makes a picked script the one Google's button is for. */
  light(script: Script): void { this.ids.set([...this.ids().filter(id => id !== script.id), script.id]); }

  // ── Respelling ──

  /** One card for each picked script that can do it. The cards follow the text as it is typed. */
  respell(): void {
    const scripts = this.respellable();
    this.answers.remove(card => !card.language && scripts.includes(card.script));
    this.answers.add(scripts.map(script => ({ script, maker: RESPELLED })));
    void this.respellAgain();
  }

  private async respellAgain(): Promise<void> {
    this.respelling?.abort();
    const cards = this.answers.respellings(), text = this.input();
    if (!cards.length) return;
    // An empty text is the same in every script.
    if (!text) { cards.forEach(card => this.answers.change(card.id, { text: '', problem: null })); return; }
    const run = this.respelling = new AbortController();
    const results = await this.engine.respellMany([text], cards.map(card => card.script.id), run.signal);
    if (run.signal.aborted) return;
    cards.forEach((card, at) => {
      if ('problem' in results) { this.answers.change(card.id, { text: '', problem: results.problem }); return; }
      const { texts, problem } = results[at];
      this.answers.change(card.id, { text: texts[0] ?? '', problem: problem ?? null });
    });
  }
}
