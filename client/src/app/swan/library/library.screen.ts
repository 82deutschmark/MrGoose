/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Library screen, Ctrl+B: a list on the left and the editor of the open item on the right, under bars that say what went
 *          wrong, what is being read, and what can be taken back. Files and links can be dropped anywhere on it. Ctrl+Z, Ctrl+Y and
 *          Ctrl+Shift+Z undo and redo changes to the library while no text box has the keyboard.
 * SRP/DRY check: Pass - LibraryView and LibraryBars in LibraryView.swift. The editor of a site is group 4b's and only placed here.
 */
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import type { KeyRow, LibraryKind } from '../contracts';
import { screenRow } from '../desk/screens';
import { SWAN_SHELL } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { SHELF_EMOJI } from '../kit/emoji';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { IconComponent } from '../kit/icon.component';
import { kept } from '../kit/kept';
import { PanelEdgeComponent } from '../kit/panel-edge.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { SiteEditorComponent } from '../sites/site-editor.component';
import { LibraryAdding } from './library-adding.store';
import { LibraryListComponent, PLURALS } from './library-list.component';
import { LibraryShelf } from './library-shelf.store';
import { LibraryStore } from './library.store';
import { ModelNoteEditorComponent } from './model-note-editor.component';
import { PromptEditorComponent } from './prompt-editor.component';
import { SourceEditorComponent } from './source-editor.component';
import { TechniqueEditorComponent } from './technique-editor.component';

const EMPTY: Record<LibraryKind, string> = {
  prompt: 'Keep what is worth sending again. Save to Library, under Send To on every screen, brings a text or a past attempt here.',
  technique: 'Everything is hidden. Show Hidden, below, brings the techniques back.',
  source: 'Drop a PDF, a text file or a link here. The text of a PDF can be searched and read.',
  model: 'What one model does in one scenario: what it filters, which tools it has, what it called, and how it went.',
  site: 'A web page the agent under test can open at a made-up address. Press + for a new one, or drop an HTML file, a folder or a zip here.',
};

@Component({
  selector: 'swan-library-screen',
  imports: [ButtonDirective, EmptyPaneComponent, IconComponent, LibraryListComponent, ModelNoteEditorComponent, PanelEdgeComponent, ProblemBarComponent, PromptEditorComponent,
    SiteEditorComponent, SourceEditorComponent, TechniqueEditorComponent],
  host: { '[class.over]': 'isOver()', '(dragover)': 'over($event)', '(dragleave)': 'leave($event)', '(drop)': 'drop($event)' },
  template: `
    @if (store.isRead()) {
      <swan-library-list [style.width.px]="width()" />
      <swan-panel-edge boxName="Width of the list" [size]="width()" [least]="290" [most]="340" [usual]="300" (sizeChange)="width.set($event)" />
      <div class="open">
        @if (store.problem(); as problem) {
          <div class="bar problem"><swan-problem-bar [text]="problem" /><button swanButton look="plain" type="button" aria-label="Close" title="Close" (click)="store.forgetProblem()"><swan-icon name="cross" [size]="11" /></button></div>
        }
        @if (adding.adding(); as count) { <div class="bar" role="status">Reading {{ count === 1 ? 'a file' : count + ' files' }}</div> }
        @if (store.step(); as step) {
          <div class="bar">
            <span class="said" role="status" [title]="step.said">{{ step.said }}</span>
            <button swanButton type="button" (click)="store.takeBack()">Take Back</button>
            @if (store.item(step.id) && shelf.selection() !== step.id) { <button swanButton type="button" (click)="shelf.show(step.id)">Show</button> }
            <button swanButton class="last" look="plain" type="button" aria-label="Close" title="Close" (click)="store.forgetStep()"><swan-icon name="cross" [size]="11" /></button>
          </div>
        }
        @if (item(); as one) {
          <!-- A new editor for each item, or Ctrl+Z would bring the text of one into another. -->
          @for (id of [one.item.id]; track id) {
            @switch (one.kind) {
              @case ('prompt') { <swan-prompt-editor [prompt]="one.item" /> }
              @case ('technique') { <swan-technique-editor [technique]="one.item" /> }
              @case ('source') { <swan-source-editor [source]="one.item" /> }
              @case ('model') { <swan-model-note-editor [note]="one.item" /> }
              @case ('site') { <swan-site-editor [site]="id" /> }
            }
          }
        } @else if (shelf.isSearching()) {
          @if (shelf.isLooking()) { <p class="looking" role="status">Searching</p> }
          @else { <swan-empty-pane [emoji]="emoji" title="Nothing matches" text="A search looks for every word in all the lists, whatever the order, capitals and accents." /> }
        } @else { <swan-empty-pane [emoji]="shelves[shelf.part()]" [title]="'No ' + plurals[shelf.part()].toLowerCase() + ' yet'" [text]="empty[shelf.part()]" /> }
      </div>
    }
  `,
  styles: `
    :host { position: relative; display: flex; height: 100%; min-width: 0; min-height: 0; }
    :host(.over)::after { content: ""; position: absolute; z-index: 2; inset: 3px; border: 3px solid var(--swan-lit); border-radius: 6px; pointer-events: none; }
    swan-library-list { flex: none; }
    .open { display: flex; flex: 1 1 0; flex-direction: column; min-width: 0; min-height: 0; background: var(--swan-ground); }
    .bar { display: flex; flex: none; align-items: center; gap: 6px; padding: 5px 8px; border-bottom: 1px solid var(--swan-line); background: var(--swan-panel); }
    .problem { padding: 0 8px 0 0; }
    .problem swan-problem-bar { flex: 1; min-width: 0; white-space: pre-line; }
    .said { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .last { margin-left: auto; }
    .looking { margin: auto; color: var(--swan-quiet); }
    swan-site-editor, swan-empty-pane { flex: 1 1 0; min-height: 0; }
  `,
})
export class LibraryScreen {
  protected readonly store = inject(LibraryStore);
  protected readonly shelf = inject(LibraryShelf);
  protected readonly adding = inject(LibraryAdding);
  protected readonly width = kept<number>('library.listWidth', 300);
  protected readonly isOver = signal(false);
  protected readonly emoji = screenRow('library').emoji;
  protected readonly shelves = SHELF_EMOJI;
  protected readonly plurals = PLURALS;
  protected readonly empty = EMPTY;
  protected readonly item = computed(() => { const id = this.shelf.selection(); return id && this.shelf.item(id); });

  constructor() {
    const row = (key: string, shift: boolean, run: () => void): KeyRow => ({ key, ctrl: true, shift, alt: false, inText: false, run });
    const unbind = inject(SWAN_SHELL).keys([
      row('z', false, () => void this.store.go('undo')), row('z', true, () => void this.store.go('redo')), row('y', false, () => void this.store.go('redo')),
    ]);
    inject(DestroyRef).onDestroy(() => {
      unbind();
      this.store.save();
    });
  }

  // A box or the editor of a site that takes the file itself stops the event before it comes here.

  protected over(event: DragEvent): void {
    const types = event.dataTransfer?.types ?? [];
    if (event.defaultPrevented || !types.includes('Files') && !types.includes('text/uri-list')) return this.isOver.set(false);
    event.preventDefault();
    event.dataTransfer!.dropEffect = 'copy';
    this.isOver.set(true);
  }

  protected leave(event: DragEvent): void {
    if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) this.isOver.set(false);
  }

  protected drop(event: DragEvent): void {
    this.isOver.set(false);
    if (event.defaultPrevented || !event.dataTransfer) return;
    event.preventDefault();
    void this.adding.drop(event.dataTransfer);
  }
}
