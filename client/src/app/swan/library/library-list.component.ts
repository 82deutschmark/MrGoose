/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The left side of the Library: the five lists, the search through all of them, the menu for something new, undo and redo, and
 *          the entries of the open list or of what was found.
 * SRP/DRY check: Pass - LibraryShelf and LibraryRow in LibraryView.swift. What is in the list is library-shelf.store.ts.
 */
import { Component, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import type { LibraryId, LibraryItem, LibraryKind } from '../contracts';
import { SWAN_DIALOGS } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI, SHELF_EMOJI, familyEmoji, techniqueEmoji } from '../kit/emoji';
import { IconComponent } from '../kit/icon.component';
import { KeyDirective } from '../kit/key.directive';
import { NameLabelComponent } from '../kit/name-label.component';
import { AddMenuComponent } from './add-menu.component';
import { ArenaSitesComponent } from './arena-sites.component';
import { actionsFor, runAction } from './item-actions';
import { KINDS, folderName, titleOfItem } from './items';
import { LibraryShelf } from './library-shelf.store';
import { LibraryStore } from './library.store';
import { ListKeysDirective } from './list-keys.directive';
import { isBuiltIn } from './techniques';

export const PLURALS: Record<LibraryKind, string> = { prompt: 'Prompts', technique: 'Techniques', source: 'Sources', model: 'Models', site: 'Sites' };

interface Entry { id: LibraryId; title: string; emoji: string; place: string; isHidden: boolean; }

@Component({
  selector: 'swan-library-list',
  imports: [AddMenuComponent, ArenaSitesComponent, ButtonDirective, IconComponent, KeyDirective, ListKeysDirective, NameLabelComponent],
  template: `
    <div class="top">
      <div class="parts" role="group" aria-label="Lists">
        @for (kind of kinds; track kind) {
          <button swanKey type="button" [height]="24" [isLit]="shelf.part() === kind && !shelf.isSearching()" [attr.aria-pressed]="shelf.part() === kind && !shelf.isSearching()" (click)="shelf.showPart(kind)">{{ plurals[kind] }}</button>
        }
      </div>
      <div class="search">
        <input type="search" aria-label="Search all of it" placeholder="Search all of it" [value]="shelf.query()" (input)="shelf.search($any($event.target).value)" (keydown.escape)="shelf.search('')" />
        @if (store.history.undoName(); as name) { <button swanButton look="plain" type="button" aria-label="Undo" [title]="'Undo ' + name + ' (Ctrl+Z)'" (click)="store.go('undo')"><swan-icon name="undo" /></button> }
        @if (store.history.redoName(); as name) { <button swanButton look="plain" type="button" aria-label="Redo" [title]="'Redo ' + name + ' (Ctrl+Y)'" (click)="store.go('redo')"><swan-icon name="redo" /></button> }
        <swan-library-add />
      </div>
    </div>
    <div #list class="list" swanListKeys [attr.aria-label]="shelf.isSearching() ? 'Found' : plurals[shelf.part()]" (keydown.delete)="remove($event)">
      @for (group of groups(); track group.name) {
        @if (group.name) { <h3>{{ group.name }}</h3> }
        @for (entry of group.entries; track entry.id) {
          <button type="button" role="option" [attr.aria-selected]="entry.id === shelf.selection()" [tabindex]="entry.id === shelf.selection() ? 0 : -1" [class.hidden]="entry.isHidden"
            [title]="entry.title" (click)="shelf.select(entry.id)" (contextmenu)="offer($event, entry.id)">
            <swan-name-label [emoji]="entry.emoji" [text]="entry.title" />
            @if (entry.place) { <small>{{ entry.place }}</small> }
          </button>
        }
      }
    </div>
    @if (offersHidden()) { <label class="foot"><input type="checkbox" [checked]="shelf.showsHidden()" (change)="shelf.showsHidden.set($any($event.target).checked)" />Show Hidden</label> }
    @if (shelf.part() === 'site' && !shelf.isSearching()) { <swan-arena-sites /> }
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; background: var(--swan-panel); }
    .top { display: flex; flex: none; flex-direction: column; gap: 6px; padding: 8px; border-bottom: 1px solid var(--swan-line); }
    .parts, .search { display: flex; align-items: center; gap: 4px; }
    .parts button { --swan-key-padding: 0 3px; flex: 1 1 auto; font-size: 11px; text-align: center; }
    .search input { flex: 1; }
    .list { flex: 1 1 0; min-height: 0; padding: 4px; overflow-y: auto; }
    h3 { padding: 8px 6px 3px; color: var(--swan-quiet); font-size: 11px; }
    .list button { display: block; width: 100%; padding: 4px 6px; border: 0; border-radius: 4px; background: none; text-align: left; cursor: default; }
    .list button:hover { background: var(--swan-ground); }
    .list button[aria-selected="true"] { background: var(--swan-chip); }
    .hidden { opacity: .6; }
    small { display: block; overflow: hidden; padding-left: 22px; color: var(--swan-quiet); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
    .foot { display: flex; flex: none; align-items: center; gap: 6px; padding: 8px; border-top: 1px solid var(--swan-line); }
  `,
})
export class LibraryListComponent {
  protected readonly shelf = inject(LibraryShelf);
  protected readonly store = inject(LibraryStore);
  private readonly dialogs = inject(SWAN_DIALOGS);
  protected readonly kinds = KINDS;
  protected readonly plurals = PLURALS;
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');

  protected readonly offersHidden = computed(() => this.shelf.part() === 'technique' && !this.shelf.isSearching()
    && (this.shelf.showsHidden() || this.shelf.library().techniques.some(one => one.isHidden)));

  protected readonly groups = computed(() => {
    if (this.shelf.isSearching()) {
      return [{ name: '', entries: this.shelf.found().flatMap(id => { const one = this.shelf.item(id); return one ? entryOf(one, placeOf(one)) : []; }) }];
    }
    const groups = new Map<string, Entry[]>();
    for (const one of this.shelf.items()) groups.set(groupOf(one), [...(groups.get(groupOf(one)) ?? []), entryOf(one, '')]);
    return [...groups].map(([name, entries]) => ({ name, entries }));
  });

  constructor() {
    // Something added or shown from elsewhere may be far down in the list.
    effect(() => {
      this.shelf.selection();
      this.groups();
      const list = this.list().nativeElement;
      setTimeout(() => list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
    });
  }

  protected remove(event: Event): void {
    const id = this.shelf.selection();
    if (!id) return;
    event.preventDefault();
    void this.store.delete(id);
  }

  protected async offer(event: MouseEvent, id: LibraryId): Promise<void> {
    event.preventDefault();
    this.shelf.select(id);
    const action = await this.dialogs.menuAt({ x: event.clientX, y: event.clientY }, actionsFor(this.store.item(id)));
    if (action) runAction(this.store, id, action);
  }
}

function groupOf(one: LibraryItem): string {
  if (one.kind === 'prompt') { const folder = folderName(one.item.folder); return folder && `${EMOJI.folder} ${folder}`; }
  return one.kind === 'model' ? one.item.challenge || 'Any challenge' : '';
}

/** `place` is for what was found, where nothing else says which list it is from. */
function entryOf(one: LibraryItem, place: string): Entry {
  return { id: one.item.id, title: titleOfItem(one), emoji: emojiOf(one), place, isHidden: one.kind === 'technique' && one.item.isHidden };
}

function emojiOf(one: LibraryItem): string {
  if (one.kind === 'technique') return one.item.isHidden ? EMOJI.hidden : isBuiltIn(one.item.id) ? techniqueEmoji(one.item.name) : SHELF_EMOJI.technique;
  const family = one.kind === 'model' ? familyEmoji(one.item.model) : EMOJI.unknown;
  return family === EMOJI.unknown ? SHELF_EMOJI[one.kind] : family;
}

function placeOf(one: LibraryItem): string {
  switch (one.kind) {
    case 'prompt': return one.item.folder;
    case 'technique': return 'Technique';
    case 'source': return one.item.pages === undefined ? one.item.link : `${one.item.pages} ${one.item.pages === 1 ? 'page' : 'pages'}`;
    case 'model': return one.item.challenge;
    case 'site': return one.item.domain;
  }
}
