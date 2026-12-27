/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Notes screen, Ctrl+9: one plain text that saves itself, beside the names of the techniques as a memory jogger. The list can
 *          be hidden, and its names can be selected and copied without their emoji.
 * SRP/DRY check: Pass - NotesView and TechniqueList in NotesView.swift. The text is notes.store.ts, the names are the Library's.
 */
import { Component, DestroyRef, inject } from '@angular/core';
import type { TextPlace } from '../contracts';
import { PutBackComponent } from '../desk/put-back.component';
import { SendMenuComponent } from '../desk/send-menu.component';
import { ButtonDirective } from '../kit/button.directive';
import { techniqueEmoji } from '../kit/emoji';
import { ExactTextComponent } from '../kit/exact-text.component';
import { kept } from '../kit/kept';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { PanelEdgeComponent } from '../kit/panel-edge.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { TextCountsComponent } from '../kit/text-counts.component';
import { BUILT_IN } from '../library/techniques';
import { PastButtonComponent } from '../past/past-button.component';
import { PastStripComponent } from '../past/past-strip.component';
import { NotesStore } from './notes.store';

const placeAt = (start: number | null): TextPlace | null => (start === null ? null : { start, length: 0 });

@Component({
  selector: 'swan-notes-screen',
  imports: [ButtonDirective, ExactTextComponent, PaneHeaderComponent, PanelEdgeComponent, PastButtonComponent, PastStripComponent, ProblemBarComponent, PutBackComponent, SendMenuComponent, TextCountsComponent],
  template: `
    <section class="notes">
      <swan-pane-header title="Notes">
        <swan-past-button screen="notes" />
        <swan-send-menu [text]="store.text()" screen="notes" />
        <swan-put-back [text]="store.lastBroughtIn()" screen="notes" />
        <button swanButton type="button" [attr.aria-expanded]="showsTechniques()" [title]="showsTechniques() ? 'Hide the list of techniques' : 'Show the list of techniques'" (click)="showsTechniques.set(!showsTechniques())">{{ showsTechniques() ? 'Hide Techniques' : 'Show Techniques' }}</button>
      </swan-pane-header>
      <swan-past-strip screen="notes" />
      <swan-problem-bar [text]="store.problem()" />
      @if (store.isRead()) { <swan-exact-text boxName="Notes" [text]="store.text()" [opensAt]="opensAt" (textChange)="store.setText($event)" /> }
      <div class="foot"><swan-text-counts [text]="store.text()" /></div>
    </section>
    @if (showsTechniques()) {
      <swan-panel-edge side="left"boxName="Width of the list of techniques" [size]="width()" [least]="240" [most]="320" [usual]="260" (sizeChange)="width.set($event)" />
      <aside [style.width.px]="width()">
        <swan-pane-header title="Techniques" />
        <ul>@for (one of techniques; track one.name) { <li><span class="emoji" aria-hidden="true">{{ one.emoji }}</span><span class="name">{{ one.name }}</span></li> }</ul>
      </aside>
    }
  `,
  styles: `
    :host { display: flex; height: 100%; min-width: 0; min-height: 0; background: var(--swan-ground); }
    .notes { display: flex; flex: 1 1 0; flex-direction: column; min-width: 0; min-height: 0; }
    swan-pane-header { flex: none; border-bottom: 1px solid var(--swan-line); }
    swan-exact-text { flex: 1 1 0; }
    .foot { flex: none; margin-top: auto; border-top: 1px solid var(--swan-line); }
    aside { display: flex; flex: none; flex-direction: column; min-height: 0; background: var(--swan-panel); }
    ul { flex: 1 1 0; min-height: 0; margin: 0; padding: 8px; overflow-y: auto; list-style: none; font-size: 11px; }
    li { display: flex; gap: 4px; margin-bottom: 7px; }
    .emoji { flex: none; width: 18px; user-select: none; }
    .name { min-width: 0; user-select: text; }
  `,
})
export class NotesScreen {
  protected readonly store = inject(NotesStore);
  protected readonly showsTechniques = kept('notes.showTechniques', true);
  protected readonly width = kept<number>('notes.listWidth', 260);
  /** Only as it was on opening, so nothing scrolls while one writes. */
  protected readonly opensAt = placeAt(this.store.lastStart());
  protected readonly techniques = BUILT_IN.map(({ name }) => ({ name, emoji: techniqueEmoji(name) }));

  constructor() { inject(DestroyRef).onDestroy(() => void this.store.save()); }
}
