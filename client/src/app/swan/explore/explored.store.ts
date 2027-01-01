/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What was found by looking around in the scenarios' worlds: dated notes and the text of the pages that were read. Owns
 *          data/swan/explored.json, which is apart from the Dossier's own file, so the operator's notes there are never touched.
 *          A thing is kept only once it is on disk, and the answer says so. SWAN_EXPLORED for the Dossier's cards and the
 *          assistants' tools. Ported from the keeping half of ExploreModel.swift and ExploredStore in Explored.swift.
 * SRP/DRY check: Pass - state and saving. What is kept and which scenarios share it is core/explored.ts, when to write is
 *          library/saved-document.ts, the live copies are explore.store.ts.
 */
import { Injectable, Injector, inject, signal } from '@angular/core';
import type { Answer, Done, Explored, ExploredPage, World, WorldSpot } from '../contracts';
import { exploredOf, farewell, forget, isExplored, keepNote, keepPages, newNote, only, removeNote, removePages, sharersOf } from '../core/explored';
import { SWAN_BRIDGE, SWAN_DESK } from '../desk/tokens';
import { SavedDocument } from '../library/saved-document';
import type { NoteToKeep, SwanExplored } from './swan-explore';

const scenariosOf = (world: Pick<World, 'scenes'>): string[] => world.scenes.map(scene => scene.id);

@Injectable({ providedIn: 'root' })
export class ExploredStore implements SwanExplored {
  private readonly injector = inject(Injector);
  private readonly list = signal<Explored[]>([]);
  readonly worlds = this.list.asReadonly();

  private readonly file = new SavedDocument({
    documents: inject(SWAN_BRIDGE).documents, name: 'explored', wait: 500, fits: isExplored, value: () => ({ worlds: this.list() }),
    words: {
      unread: 'What was found in the worlds could not be read, so nothing will be saved over it.',
      misshapen: 'What was found in the worlds could not be read. The file is kept under another name at the next save.',
      aside: file => `The file with what was found before could not be read. It is kept as ${file}.`, unsaved: 'What was found was not saved',
    },
  });
  readonly problem = this.file.problem;
  readonly isRead = this.file.isRead;
  private readonly reading = this.file.start(saved => this.list.set(saved.worlds));

  constructor() {
    // Registering in the constructor would ask for other stores while they are being made.
    queueMicrotask(() => this.injector.get(SWAN_DESK).onSave(() => this.file.save()));
  }

  of(slug: string, scenarios: Iterable<string>): Explored[] { return exploredOf(this.list(), slug, scenarios); }

  async keepNote(note: NoteToKeep, spot: WorldSpot, sites: string[], mark: string[]): Promise<Answer<{ spots: WorldSpot[] }>> {
    const kept = newNote(note);
    const saved = await this.change(worlds => keepNote(worlds, kept, spot, sites, mark));
    return 'problem' in saved ? saved : { spots: sharersOf(this.list(), kept.id) };
  }

  keepPages(pages: ExploredPage[], isWhole: boolean, spot: WorldSpot, sites: string[], mark: string[]): Promise<Answer<Done>> {
    return this.change(worlds => keepPages(worlds, pages, isWhole, spot, sites, mark));
  }

  removeNote(note: string): void { void this.change(worlds => removeNote(worlds, note)); }
  removePages(world: string): void { void this.change(worlds => removePages(worlds, world)); }
  forget(world: Pick<World, 'slug' | 'scenes'>): void { void this.change(worlds => forget(worlds, world.slug, scenariosOf(world))); }

  farewell(world: Pick<World, 'slug' | 'scenes' | 'summary'>, hasNotes: boolean): string {
    return farewell(only(this.list(), world.slug, scenariosOf(world)), hasNotes, world.summary !== '');
  }

  forgetProblem(): void { this.file.forgetProblem(); }

  /** Changes the list once the file was read, and answers when the change is on disk, or with why it is not. */
  private async change(work: (worlds: Explored[]) => Explored[]): Promise<Answer<Done>> {
    await this.reading;
    const now = this.list(), next = work(now);
    if (next === now) return { done: true };
    this.list.set(next);
    this.file.saveSoon();
    return this.file.save();
  }
}
