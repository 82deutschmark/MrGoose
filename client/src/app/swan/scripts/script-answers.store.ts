/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The cards under Answers on Scripts, newest first: respellings, which follow the text as it is typed, and translations,
 *          which stay as they were made. Not kept after the app closes. Ported from ScriptAnswer in ScriptsView.swift.
 * SRP/DRY check: Pass - the list and nothing else. What fills a card is scripts.store.ts and script-translator.ts.
 */
import { Injectable, computed, signal } from '@angular/core';
import type { Origin, TranslateLanguage } from '../contracts';
import { labelOf } from './script-languages';
import type { Script } from './scripts-table';

/** One card: the text in another script's letters, or a translation. */
export interface ScriptAnswer {
  readonly id: string;
  readonly script: Script;
  /** null for a respelling. */
  readonly language: TranslateLanguage | null;
  /** The text it was made from and who was asked, so that Google is not asked the same thing twice. */
  readonly source: string;
  readonly service: string;
  /** The box a translation's text came from. By the time it is put back, the screen may hold another box's text. */
  readonly origin: Origin | null;
  readonly text: string;
  /** How it was made, such as "Translated by Google". */
  readonly maker: string;
  readonly problem: string | null;
  readonly working: boolean;
}
type Beginning = Pick<ScriptAnswer, 'script' | 'maker'> & Partial<ScriptAnswer>;

export const nameOfAnswer = ({ script, language }: ScriptAnswer): string => (language ? labelOf(script, language) : script.name);

@Injectable({ providedIn: 'root' })
export class ScriptAnswersStore {
  private readonly cards = signal<readonly ScriptAnswer[]>([]);
  readonly list = this.cards.asReadonly();
  readonly respellings = computed(() => this.cards().filter(card => !card.language));
  /** All cards that have a text, for Copy All. */
  readonly everything = computed(() => this.cards().filter(card => card.text).map(card => `${nameOfAnswer(card)}\n${card.text}`).join('\n\n'));

  /** New cards at the top, in the order given. */
  add(beginnings: Beginning[]): ScriptAnswer[] {
    const cards = beginnings.map((one): ScriptAnswer => ({
      id: crypto.randomUUID(), language: null, source: '', service: '', origin: null, text: '', problem: null, working: false, ...one,
    }));
    this.cards.update(all => [...cards, ...all]);
    return cards;
  }

  change(id: string, change: Partial<ScriptAnswer>): void {
    this.cards.update(all => all.map(card => (card.id === id ? { ...card, ...change } : card)));
  }

  remove(which: (card: ScriptAnswer) => boolean): void { this.cards.update(all => all.filter(card => !which(card))); }
  close(id: string): void { this.remove(card => card.id === id); }
  closeAll(): void { this.remove(card => !card.working); }

  toTop(id: string): void { this.cards.update(all => [...all.filter(card => card.id === id), ...all.filter(card => card.id !== id)]); }
}
