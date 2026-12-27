/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Every change to the library: typing, adding, deleting, taking back, undo and redo, and what other screens keep in it. Owns
 *          data/swan/library.json, which it saves by itself. The file of a deleted source is moved aside by the backend and comes back
 *          with Undo. SWAN_LIBRARY for the rest of the layout. Ported from LibraryModel.swift.
 * SRP/DRY check: Pass - changing only. What is shown is library-shelf.store.ts, new files are library-adding.store.ts, when to write
 *          is saved-document.ts, and what an item is lives in items.ts.
 */
import { Injectable, Injector, computed, inject, signal } from '@angular/core';
import type { LibraryId, LibraryItem, LibraryKind, LibraryPrompt, LibrarySite, NamedText, Origin, SiteFile, SwanLibrary } from '../contracts';
import { fieldNames } from '../core/surfaces';
import { SWAN_ARENA, SWAN_BACKEND, SWAN_BRIDGE, SWAN_DESK } from '../desk/tokens';
import { ItemHistory, type Direction } from './item-history';
import { changedFiles, copyOf, folderName, itemsOf, newId, openedLibrary, savedLibrary, shortTitle, titleOfItem, withFiles, withItem, withoutItem } from './items';
import { LibraryShelf } from './library-shelf.store';
import { fitsLibrary } from './library-shape';
import { keptPrompt } from './prompts';
import { SavedDocument } from './saved-document';
import { BUILT_IN, isBuiltIn } from './techniques';

/** Something that was deleted or changed and can be taken back with one press. */
export interface LibraryStep {
  id: LibraryId; said: string;
  /** null when there was none */ before: LibraryItem | null;
  /** Files of a site that went or were replaced. They can be put back also after typing on in the others. */
  files: SiteFile[];
  isTypedOver: boolean;
}

/** The backend's sentence for a file that is not there any more. A source without its file can still be deleted. */
const FILE_IS_GONE = 'The file is gone.';

@Injectable({ providedIn: 'root' })
export class LibraryStore implements SwanLibrary {
  private readonly injector = inject(Injector);
  private readonly backend = inject(SWAN_BACKEND);
  private readonly shelf = inject(LibraryShelf);
  readonly library = this.shelf.library;

  private readonly file = new SavedDocument({
    documents: inject(SWAN_BRIDGE).documents, name: 'library', wait: 500, fits: fitsLibrary, value: () => savedLibrary(this.library()),
    words: {
      unread: 'Your library file could not be read, so nothing will be saved over it.',
      misshapen: 'Your library file could not be read. It will be kept under another name when you change something here.',
      aside: file => `Your earlier library could not be read. It was kept as ${file}, and a new one was started.`, unsaved: 'The library was not saved',
    },
  });
  readonly isRead = this.file.isRead;
  /** Kept apart from the file's, because saving happens by itself all the time and says nothing about a paper that could not be read. */
  private readonly actionProblem = signal<string | null>(null);
  readonly problem = computed(() => [this.file.problem(), this.actionProblem()].filter(Boolean).join('\n') || null);
  private readonly lastStep = signal<LibraryStep | null>(null);
  readonly step = this.lastStep.asReadonly();
  readonly history = new ItemHistory();
  /** Counts what is typed, so a file that was slow to read does not open over the item one went on with. */
  typed = 0;

  /** The names under which the files of deleted sources were kept, by the source's id. */
  private readonly gone = new Map<LibraryId, string>();
  /** Sources whose file is being moved right now. */
  private readonly moving = new Set<LibraryId>();

  constructor() {
    void this.file.start(saved => this.shelf.open(openedLibrary(saved)));
    // Asking for the Desk here would ask for it while it may still be being made.
    queueMicrotask(() => this.injector.get(SWAN_DESK).onSave(() => this.file.save()));
  }

  item(id: LibraryId): LibraryItem | null { return this.shelf.item(id); }
  newId(kind: LibraryKind): LibraryId { return newId(kind); }
  save(): void { void this.file.save(); }

  say(problem: string | null): void { this.actionProblem.set(problem); }
  forgetProblem(): void {
    this.file.forgetProblem();
    this.actionProblem.set(null);
  }

  // ── changing ──

  /** Typing in an editor. It has the text boxes' own undo. */
  edit(one: LibraryItem): void {
    const { id } = one.item, before = this.item(id);
    // The editor of something just deleted may still hand in its last words, and must not bring it back.
    if (!before) return;
    this.typed++;
    this.shelf.replace(withItem(this.library(), one), id, true);
    // Taking an earlier change back now would take what was typed along. A file that went is put back by itself, unless it is that very file.
    const step = this.step();
    if (step?.id === id) {
      const typedIn = changedFiles(before, one);
      const isLost = !step.files.length || step.files.some(file => typedIn.includes(file.path));
      this.lastStep.set(isLost ? null : { ...step, isTypedOver: true });
    }
    this.history.forget(id);
    this.file.saveSoon();
  }

  /** Adds an item and opens it. */
  add(one: LibraryItem): void {
    this.file.whenRead(() => {
      void this.set(one.item.id, one, 'Add to Library');
      this.shelf.show(one.item.id);
    });
  }

  /** From another screen, which says nothing about the kind of change. A site that got or lost a file gets a way back in sight; anything
   *  else counts as typing, unless `words` say what happened. What the Arena has of a site is not a change of the site. */
  put(one: LibraryItem, words?: string): void {
    this.file.whenRead(() => {
      const before = this.item(one.item.id);
      if (!before) { void this.set(one.item.id, one, 'Add to Library'); return; }
      if (words) { void this.change(one, words); return; }
      if (before.kind === 'site' && one.kind === 'site') {
        const said = fileChange(before.item, one.item);
        if (said) { void this.change(one, said); return; }
        if (isOnlyUpload(before.item, one.item)) {
          this.shelf.replace(withItem(this.library(), one), one.item.id);
          this.file.saveSoon();
          return;
        }
      }
      this.edit(one);
    });
  }

  /** A change that is worth a way back in sight. */
  async change(one: LibraryItem, said: string): Promise<void> {
    const { id } = one.item, before = this.item(id);
    if (!await this.set(id, one, 'Library Change')) return;
    const lost = before?.kind === 'site' ? changedFiles(before, one).flatMap(path => before.item.files.find(file => file.path === path) ?? []) : [];
    this.lastStep.set({ id, said, before, files: lost, isTypedOver: false });
  }

  duplicate(id: LibraryId): void {
    const one = this.item(id), copy = one && copyOf(one);
    if (copy) this.add(copy);
  }

  /** A built-in technique can only be hidden. */
  async delete(id: LibraryId): Promise<void> {
    const one = this.item(id);
    if (!one || isBuiltIn(id)) return;
    const before = this.shelf.part() === one.kind ? this.shelf.items().map(item => item.item.id) : itemsOf(this.library(), one.kind).map(item => item.item.id);
    const foundBefore = this.shelf.found();
    if (!await this.set(id, null, 'Delete')) return;
    this.lastStep.set({ id, said: `“${shortTitle(one)}” was deleted.`, before: one, files: [], isTypedOver: false });
    this.shelf.moveOn(id, before, foundBefore);
  }

  /** A built-in technique as it came. */
  restore(id: LibraryId): void {
    const item = BUILT_IN.find(one => one.id === id);
    if (item) void this.set(id, { kind: 'technique', item }, 'As It Came');
  }

  async takeBack(): Promise<void> {
    const step = this.step(), now = step && this.item(step.id);
    if (!step) return;
    if (step.files.length && step.isTypedOver && now?.kind === 'site') {
      await this.set(step.id, { kind: 'site', item: withFiles(now.item, step.files) }, 'Library Change');
      this.shelf.show(step.id);
      return;
    }
    if (await this.set(step.id, step.before, 'Library Change') && step.before) this.shelf.show(step.id);
  }
  forgetStep(): void { this.lastStep.set(null); }

  async go(direction: Direction): Promise<void> {
    const step = this.history.take(direction);
    if (step && !await this.set(step.id, step.before, step.name, direction)) this.history.add(direction, step);
  }

  /** Puts an item in or takes it out, whichever way that is. False when the file of a source could not be moved. Only a source with a
   *  file waits for the backend; everything else is done when this returns. */
  private async set(id: LibraryId, wanted: LibraryItem | null, name: string, direction?: Direction): Promise<boolean> {
    if (this.moving.has(id)) return false;
    let target = wanted, before = this.item(id), lost: string | null = null;
    if (before?.kind === 'source' && before.item.file && !target) {
      const problem = await this.moveAway(id, before.item.file);
      if (problem) {
        this.actionProblem.set(`The file of this source could not be moved, so it stays in the library: ${problem}`);
        return false;
      }
      before = this.item(id);   // its title may have been typed on meanwhile
    } else if (target?.kind === 'source' && !before && this.gone.has(id)) {
      const file = await this.bringBack(id);
      if (typeof file === 'string') target = { kind: 'source', item: { ...target.item, file } };
      else {
        // Its title, link and notes come back also without the file. Another source may have a file by that name by now.
        lost = `“${titleOfItem(target)}” is back, but its file is not: ${file.problem}`;
        const { file: _file, pages: _pages, ...bare } = target.item;
        target = { kind: 'source', item: { ...bare, length: 0 } };
      }
    } else if (target?.kind === 'source' && before?.kind === 'source') {
      // Its file may have another name than when this was remembered.
      const { file, pages, length } = before.item;
      target = { kind: 'source', item: { ...target.item, file, pages, length } };
    } else if (target?.kind === 'site' && before?.kind === 'site') {
      // Taking a change back does not take back the upload.
      const { uploaded, uploadedMark, uploadedDomain } = before.item;
      target = { kind: 'site', item: { ...target.item, uploaded, uploadedMark, uploadedDomain } };
    }
    this.shelf.replace(target ? withItem(this.library(), target) : withoutItem(this.library(), id), id);
    if (lost) this.actionProblem.set(lost);
    if (target?.kind === 'source' && !before) this.shelf.readAlso(target.item);
    this.lastStep.set(null);
    this.file.saveSoon();
    if (direction) this.history.add(direction === 'undo' ? 'redo' : 'undo', { id, before, name }); else this.history.remember({ id, before, name });
    return true;
  }

  /** Gives the problem, or null. */
  private async moveAway(id: LibraryId, file: string): Promise<string | null> {
    this.moving.add(id);
    const answer = await this.backend.call('DELETE /api/swan/sources/{file}', { file }, null);
    this.moving.delete(id);
    if (!('problem' in answer)) { this.gone.set(id, answer.removed); return null; }
    return answer.problem === FILE_IS_GONE ? null : answer.problem;
  }

  private async bringBack(id: LibraryId): Promise<string | { problem: string }> {
    this.moving.add(id);
    const answer = await this.backend.call('POST /api/swan/sources/{file}/restore', { file: this.gone.get(id)! }, null);
    this.moving.delete(id);
    if ('problem' in answer) return answer;
    this.gone.delete(id);
    return answer.file;
  }

  // ── the rest of the app ──

  keepText(text: string, from: Origin | null): void {
    if (!from) return this.keep(keptPrompt('', [{ name: 'Text', text }], ''));
    const named: NamedText = 'spot' in from.box ? { name: from.name, text, spot: from.box.spot } : { name: this.wholeName(from, from.box.field), text };
    this.keep(keptPrompt('', [named], folderName(from.challenge)));
  }

  keepTexts(title: string, texts: NamedText[]): void {
    this.keep(keptPrompt(title, texts, folderName(this.injector.get(SWAN_ARENA).front().challenge()?.slug ?? '')));
  }

  reveal(id: LibraryId): void {
    this.shelf.show(id);
    this.injector.get(SWAN_DESK).show('library');
  }

  private keep(prompt: LibraryPrompt): void {
    this.add({ kind: 'prompt', item: prompt });
    this.injector.get(SWAN_DESK).show('library');
  }

  /** The name that says which copy of its surface the box is. Only on the page it came from: another scenario has other boxes by the
   *  same ids. */
  private wholeName(from: Origin, field: string): string {
    const tab = this.injector.get(SWAN_ARENA).front(), challenge = tab.challenge(), form = tab.form();
    const scenario = challenge?.slug === from.challenge && form?.scenario === from.scenario ? challenge.scenarios.find(one => one.id === form.scenario) : undefined;
    if (!form || !scenario || tab.nameOf(field) !== from.name) return from.name;
    return fieldNames(form, scenario).find(one => one.box === field)?.name ?? from.name;
  }
}

/** The sentence for a site that got, lost or changed whole files. null for typing in one, a new name for one, and an empty new one. */
function fileChange(before: LibrarySite, after: LibrarySite): string | null {
  const changed = changedFiles({ kind: 'site', item: before }, { kind: 'site', item: after });
  const fresh = changed.flatMap(path => after.files.find(file => file.path === path) ?? []), gone = changed.filter(path => !after.files.some(file => file.path === path));
  const title = shortTitle({ kind: 'site', item: after });
  if (gone.length && !fresh.length) return `${gone.length === 1 ? gone[0] : `${gone.length} files`} ${gone.length === 1 ? 'was' : 'were'} taken out of “${title}”.`;
  const [only] = fresh, old = before.files.find(file => file.path === (gone[0] ?? only?.path));
  const isTyping = fresh.length <= 1 && (gone.length ? old?.text === only?.text && old?.blob === only?.blob : old ? old.text !== undefined && only?.text !== undefined : !only?.text && !only?.blob);
  return isTyping ? null : `${fresh.length === 1 ? only.path : `${fresh.length} files`} went in “${title}”.`;
}

/** Only what the Arena has of it is another. */
function isOnlyUpload(before: LibrarySite, after: LibrarySite): boolean {
  const own = ({ uploaded: _uploaded, uploadedMark: _mark, uploadedDomain: _domain, ...site }: LibrarySite) => JSON.stringify(Object.entries(site).sort());
  return own(before) === own(after);
}
