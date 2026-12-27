/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The worlds gathered from every challenge that was opened, the operator's notes about them, and one summary at a time by
 *          the operator's own model. Reading a challenge asks nothing of the Arena; a model is asked only when a button is pressed.
 *          Owns data/swan/dossier.json. SWAN_DOSSIER for the Desk and Tape. Ported from DossierModel in DossierView.swift.
 * SRP/DRY check: Pass - state and saving. What a world is lives in worlds.ts, when to write in saved-document.ts.
 */
import { Injectable, Injector, computed, inject, signal } from '@angular/core';
import type { AskHandle, AnswerPart, Challenge, ScenarioTag, SwanDossier, World } from '../contracts';
import { SWAN_ARENA, SWAN_BRIDGE, SWAN_DESK, SWAN_MODELS } from '../desk/tokens';
import { SavedDocument } from '../library/saved-document';
import { namesIn, type WorldName } from './world-names';
import { requestFor } from './world-request';
import { isDossier, mergeWorlds, splitWorlds, textOf, worldsIn } from './worlds';

const UNREAD = 'Your dossier file could not be read, so nothing will be saved over it.';

@Injectable({ providedIn: 'root' })
export class DossierStore implements SwanDossier {
  private readonly injector = inject(Injector);
  private readonly list = signal<World[]>([]);
  readonly worlds = this.list.asReadonly();

  private readonly file = new SavedDocument({
    documents: inject(SWAN_BRIDGE).documents, name: 'dossier', wait: 500, fits: isDossier, value: () => this.list(),
    words: {
      unread: UNREAD, misshapen: 'Your dossier file could not be read. It will be kept under another name when something changes here.',
      aside: file => `Your earlier dossier could not be read. It was kept as ${file}, and a new one was started.`, unsaved: 'The dossier was not saved',
    },
  });
  readonly isRead = this.file.isRead;
  private readonly modelProblem = signal<string | null>(null);
  readonly problem = computed(() => [this.file.problem(), this.modelProblem()].filter(Boolean).join('\n') || null);

  private readonly job = signal<{ world: string; saying: string } | null>(null);
  /** The world a model is writing about now, and who is being asked. */
  readonly writing = this.job.asReadonly();
  private handle: AskHandle | null = null;
  /** Names already found, by the text they were found in. */
  private readonly found = new Map<string, { text: string; names: WorldName[] }>();

  constructor() {
    void this.file.start(saved => this.list.set(splitWorlds(saved)));
    // Registering in the constructor would ask for other stores while they are being made.
    queueMicrotask(() => {
      this.injector.get(SWAN_DESK).onSave(() => this.file.save());
      const arena = this.injector.get(SWAN_ARENA, null);
      arena?.onChallenge(challenge => this.learn(challenge));
      for (const tab of arena?.tabs() ?? []) { const challenge = tab.challenge(); if (challenge) this.learn(challenge); }
    });
  }

  /** A challenge was read on the Arena page. */
  private learn(challenge: Challenge): void {
    this.file.whenRead(() => {
      const merged = mergeWorlds(worldsIn(challenge), this.list());
      if (JSON.stringify(merged) === JSON.stringify(this.list())) return;
      this.list.set(merged);
      this.file.saveSoon();
    });
  }

  worldOf(tag: ScenarioTag): World | null {
    return this.list().find(world => world.slug === tag.challenge && world.scenes.some(scene => scene.id === tag.id)) ?? null;
  }

  /** Finding them takes long enough to feel while a summary streams in, so they are kept until a brief changes. */
  namesOf(world: World): WorldName[] {
    const text = textOf(world, false), known = this.found.get(world.id);
    if (known?.text === text) return known.names;
    const names = namesIn(text);
    this.found.set(world.id, { text, names });
    return names;
  }

  setNotes(notes: string, id: string): void {
    this.change(id, { notes });
    this.file.saveSoon();
  }

  /** Takes a world off the list. It comes back, without the notes, the next time its challenge is opened. */
  forget(id: string): void {
    if (this.job()?.world === id) this.stop();
    this.list.update(worlds => worlds.filter(world => world.id !== id));
    this.file.saveSoon();
  }

  // ── a summary ──

  /** One answer from the main model, or the fallback. */
  summarize(world: World): void {
    this.stop();
    this.modelProblem.set(null);
    this.job.set({ world: world.id, saying: 'Asking' });
    const answer = { text: '', by: '' };
    // A part that still arrives after Stop belongs to nobody. It is held by the job, because the first part may come before `ask` gives its handle.
    const mine = {};
    this.current = mine;
    this.handle = this.injector.get(SWAN_MODELS).ask({
      messages: [{ id: crypto.randomUUID(), role: 'user', text: requestFor(world), reasoning: '' }],
      onPart: part => { if (this.current === mine) this.receive(part, world.id, answer); },
    });
  }
  private current: object | null = null;

  private receive(part: AnswerPart, world: string, answer: { text: string; by: string }): void {
    const say = (saying: string) => this.job.set({ world, saying });
    if (part.type === 'loading') say(`Loading ${part.model.name}, which can take minutes`);
    if (part.type === 'speaker') {
      answer.by = `${part.model.name} on ${part.model.source}`;
      say(`Asking ${part.model.name}`);
    }
    if (part.type === 'text') {
      answer.text += part.text;
      const summary = answer.text.trim();
      if (!summary) return;
      this.change(world, { summary, summaryBy: answer.by });
      this.file.saveSoon();
    }
    if (part.type !== 'end') return;
    if (part.outcome === 'failed') this.modelProblem.set(part.problem ?? 'The model could not be asked.');
    else if (part.outcome === 'complete' && !answer.text.trim()) this.modelProblem.set('The model sent no summary.');
    this.finish();
  }

  stop(): void {
    this.handle?.stop();
    if (this.job()) this.finish();
  }

  private finish(): void {
    this.job.set(null);
    this.handle = this.current = null;
    void this.file.save();
  }

  /** The screen is left. A failure is shown when it opens again. */
  save(): void { void this.file.save(); }

  private change(id: string, values: Partial<World>): void {
    this.list.update(worlds => worlds.map(world => (world.id === id ? { ...world, ...values } : world)));
  }
}
