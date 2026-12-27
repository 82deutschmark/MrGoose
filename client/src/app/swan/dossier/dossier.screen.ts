/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Dossier screen, Ctrl+D: the worlds on the left, the picked one in the middle, the operator's own notes about it on the
 *          right. The notes save themselves.
 * SRP/DRY check: Pass - places the parts and keeps which world is picked. DossierView and WorldNotes in DossierView.swift.
 */
import { Component, DestroyRef, computed, inject } from '@angular/core';
import type { World } from '../contracts';
import { screenRow } from '../desk/screens';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { kept } from '../kit/kept';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { PanelEdgeComponent } from '../kit/panel-edge.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { TextCountsComponent } from '../kit/text-counts.component';
import { DossierStore } from './dossier.store';
import { WorldListComponent } from './world-list.component';
import { WorldPageComponent } from './world-page.component';
import { pickedWorld } from './worlds';

@Component({
  selector: 'swan-dossier-screen',
  imports: [EmptyPaneComponent, PaneHeaderComponent, PanelEdgeComponent, ProblemBarComponent, TextCountsComponent, WorldListComponent, WorldPageComponent],
  template: `
    @if (page(); as world) {
      <swan-world-list [style.width.px]="listWidth()" [worlds]="store.worlds()" [picked]="world.id" (pickedChange)="picked.set($event)" />
      <swan-panel-edge boxName="Width of the list" [size]="listWidth()" [least]="150" [most]="260" [usual]="180" (sizeChange)="listWidth.set($event)" />
      <swan-world-page [world]="world" />
      <swan-panel-edge side="left" boxName="Width of the notes" [size]="notesWidth()" [least]="200" [most]="420" [usual]="260" (sizeChange)="notesWidth.set($event)" />
      <section [style.width.px]="notesWidth()">
        <swan-pane-header [emoji]="notesEmoji" title="My notes" />
        <!-- A new box for each world, or Ctrl+Z would bring the notes of one into another. -->
        @for (id of [world.id]; track id) { <textarea aria-label="My notes about this world" [value]="notes()" (input)="store.setNotes($any($event.target).value, id)"></textarea> }
        <swan-text-counts [text]="notes()" />
      </section>
    } @else if (store.isRead()) {
      <div class="none">
        <swan-problem-bar [text]="store.problem()" />
        <swan-empty-pane [emoji]="emoji" title="No worlds yet" text="Open a challenge on the Arena screen. Each made-up world in it is gathered here from its briefs and kept on this computer." />
      </div>
    }
  `,
  styles: `
    :host { display: flex; height: 100%; min-width: 0; min-height: 0; }
    /* In a small window the sides give way, down to the least they can be dragged to. */
    swan-world-list { flex: 0 1 auto; min-width: 150px; }
    swan-world-page { flex: 1 1 0; min-width: 300px; }
    section { display: flex; flex: 0 1 auto; flex-direction: column; min-width: 200px; background: var(--swan-text-box); }
    textarea { flex: 1 1 0; min-height: 0; padding: 8px; border: solid var(--swan-line); border-width: 1px 0; border-radius: 0; resize: none; background: none; font: 13px/1.45 var(--swan-sans); }
    textarea:focus-visible { outline-offset: -2px; }
    .none { display: flex; flex: 1; flex-direction: column; min-width: 0; }
    .none swan-empty-pane { flex: 1; }
  `,
})
export class DossierScreen {
  protected readonly store = inject(DossierStore);
  protected readonly picked = kept('dossier.world', '');
  protected readonly listWidth = kept<number>('dossier.listWidth', 180);
  protected readonly notesWidth = kept<number>('dossier.notesWidth', 260);
  protected readonly emoji = screenRow('dossier').emoji;
  protected readonly notesEmoji = screenRow('notes').emoji;

  private readonly world = computed(() => pickedWorld(this.picked(), this.store.worlds()));
  /** The same one while only its notes change, so the page is not laid out again for every letter typed beside it. */
  protected readonly page = computed(() => this.world(), { equal: isSamePage });
  protected readonly notes = computed(() => this.world()?.notes ?? '');

  constructor() { inject(DestroyRef).onDestroy(() => this.store.save()); }
}

function isSamePage(one: World | null, other: World | null): boolean {
  if (!one || !other) return one === other;
  return one.id === other.id && one.challenge === other.challenge && one.scenes === other.scenes && one.summary === other.summary && one.summaryBy === other.summaryBy;
}
