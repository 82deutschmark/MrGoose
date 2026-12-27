/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The library as it is now and what is shown of it: which list, which item is open, and what a search finds. The texts of the
 *          sources' files are read from the backend at the first search and then kept for the next ones.
 * SRP/DRY check: Pass - the looking half of LibraryModel.swift. Changing, saving and undoing are library.store.ts, finding library-index.ts.
 */
import { Injectable, computed, inject, signal } from '@angular/core';
import type { Answer, LibraryDocument, LibraryId, LibraryItem, LibraryKind, LibrarySource } from '../contracts';
import { SWAN_BACKEND } from '../desk/tokens';
import { allItems, emptyLibrary, itemIn, kindOf, listed } from './items';
import { LibraryIndex } from './library-index';

@Injectable({ providedIn: 'root' })
export class LibraryShelf {
  private readonly backend = inject(SWAN_BACKEND);
  private readonly held = signal<LibraryDocument>(emptyLibrary());
  readonly library = this.held.asReadonly();

  private readonly openPart = signal<LibraryKind>('prompt');
  /** Which list is shown while nothing is searched for. */
  readonly part = this.openPart.asReadonly();
  private readonly typedQuery = signal('');
  readonly query = this.typedQuery.asReadonly();
  readonly isSearching = computed(() => !!this.query().trim());
  /** The item last picked in each list, and the one picked among what was found. */
  private readonly picked = signal<Partial<Record<LibraryKind, string>>>({});
  private readonly pickedFound = signal<string | null>(null);
  private readonly matches = signal<string[]>([]);
  /** Best first, and only for the search it belongs to. */
  readonly found = this.matches.asReadonly();
  /** Still going through the files, so what is not found yet may be found in a moment. */
  readonly isLooking = signal(false);
  readonly showsHidden = signal(false);

  private readonly index = new LibraryIndex();
  /** Sites that changed since they were last made searchable. */
  private readonly unread = new Set<string>();
  private reading: Promise<void> | null = null;
  private searches = 0;

  /** The items of one list, in its order. */
  readonly items = computed(() => listed(this.library(), this.part(), this.showsHidden()));

  /** The item whose editor is open. */
  readonly selection = computed<LibraryId | null>(() => {
    if (this.isSearching()) {
      const found = this.found(), picked = this.pickedFound();
      return (picked && found.includes(picked) ? picked : found[0] ?? null) as LibraryId | null;
    }
    const picked = this.picked()[this.part()];
    return (picked && this.item(picked) ? picked as LibraryId : this.items()[0]?.item.id) ?? null;
  });

  item(id: string): LibraryItem | null { return itemIn(this.library(), id); }

  // ── showing ──

  select(id: string | null): void {
    const kind = id && kindOf(id);
    if (!kind) return;
    this.picked.update(picked => ({ ...picked, [kind]: id }));
    if (this.isSearching()) this.pickedFound.set(id);
  }

  showPart(part: LibraryKind): void {
    this.openPart.set(part);
    this.search('');
  }

  /** Opens an item in its own list. */
  show(id: string): void {
    const kind = kindOf(id);
    if (!kind) return;
    this.showPart(kind);
    this.select(id);
  }

  /** Whoever adds something slow sees with this whether the operator went on with something else. */
  readonly place = computed(() => [this.part(), this.query(), this.selection()].join('\n'));

  // ── changing, for library.store.ts ──

  /** The library as it was read from its file. */
  open(library: LibraryDocument): void {
    this.held.set(library);
    for (const item of allItems(library)) this.index.put(item);
  }

  /** Makes a change without another item opening because of it. The open one may only be the first of its list, and a new title can
   *  put another in that place while one types. */
  replace(library: LibraryDocument, id: LibraryId, isTyping = false): void {
    const open = this.selection();
    this.held.set(library);
    if (open && this.item(open)) this.select(open);
    const item = this.item(id);
    if (!item) this.index.remove(id);
    // A site can be long, so it is made searchable when somebody searches and not at every key.
    else if (isTyping && item.kind === 'site') this.unread.add(id);
    else this.index.put(item);
    if (this.isSearching()) void this.look(true);
  }

  /** The one below takes the place of one that was deleted, so several can be deleted one after another. `before` and `foundBefore`
   *  are the lists while it was still there. */
  moveOn(id: string, before: string[], foundBefore: string[]): void {
    const kind = kindOf(id);
    if (kind && this.picked()[kind] === id) this.picked.update(picked => ({ ...picked, [kind]: neighbour(before, id) }));
    if (this.pickedFound() === id) this.pickedFound.set(neighbour(foundBefore, id) ?? null);
    this.matches.update(found => found.filter(one => one !== id));
  }

  // ── searching ──

  search(query: string): void {
    if (query === this.query()) return;
    this.typedQuery.set(query);
    void this.look();
  }

  /** `again` is for the same search after a change. What is open then stays among what was found, also when its new text no longer
   *  matches, or its box would go away while one types in it. */
  private async look(again = false): Promise<void> {
    const mine = ++this.searches, query = this.query();
    if (!this.isSearching()) {
      this.matches.set([]);
      this.isLooking.set(false);
      return;
    }
    this.isLooking.set(true);
    // What is known already comes at once. The texts of the files may take a while the first time.
    this.matches.set(this.matching(query, again));
    await this.readFiles();
    if (mine !== this.searches) return;
    this.matches.set(this.matching(query, again));
    this.isLooking.set(false);
  }

  private matching(query: string, again: boolean): string[] {
    for (const id of this.unread) { const item = this.item(id); if (item) this.index.put(item); }
    this.unread.clear();
    const ids = this.index.search(query).filter(id => { const one = this.item(id); return one && !(one.kind === 'technique' && one.item.isHidden); });
    const open = this.selection(), at = open ? this.found().indexOf(open) : -1;
    return again && open && at !== -1 && !ids.includes(open) && this.item(open) ? [...ids.slice(0, at), open, ...ids.slice(at)] : ids;
  }

  /** Makes the texts of the sources' files searchable, once. */
  private readFiles(): Promise<void> {
    this.reading ??= (async () => { for (const source of this.library().sources) await this.readFile(source); })();
    return this.reading;
  }

  /** A source that came after the first reading. Before the first search nothing is read, and that search reads them all. */
  readAlso(source: LibrarySource): void { if (this.reading) this.reading = this.reading.then(() => this.readFile(source)); }

  private async readFile(source: LibrarySource): Promise<void> {
    if (!source.file || !source.length) return;
    const answer = await this.textOf(source.file);
    if (!('problem' in answer)) this.index.putFile(answer.text, source.id);
  }

  textOf(file: string): Promise<Answer<{ text: string }>> { return this.backend.call('GET /api/swan/sources/{file}/text', { file }, null); }
}

function neighbour(ids: string[], id: string): string | undefined {
  const at = ids.indexOf(id);
  return at === -1 ? undefined : ids[at + 1] ?? ids[at - 1];
}
