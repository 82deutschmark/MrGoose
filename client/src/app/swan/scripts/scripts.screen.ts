/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Scripts screen, Ctrl+3: the text, the scripts as tiles, what to do with the picked ones, and the answers, one
 *          under the other. The tiles take what room they need, unless that leaves too little for the buttons and one
 *          answer; then they scroll. Heights follow ScriptsView in ScriptsView.swift.
 * SRP/DRY check: Pass - places the parts and sizes them. Text and picks are scripts.store.ts.
 */
import { Component, computed, inject } from '@angular/core';
import { SWAN_PAST } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { ExactTextComponent } from '../kit/exact-text.component';
import { TextPaneComponent } from '../kit/text-pane.component';
import { PastButtonComponent } from '../past/past-button.component';
import { PastStripComponent } from '../past/past-strip.component';
import { ScriptActionsComponent } from './script-actions.component';
import { ScriptAnswersComponent } from './script-answers.component';
import { ScriptTilesComponent } from './script-tiles.component';
import { ScriptsStore } from './scripts.store';

@Component({
  selector: 'swan-scripts-screen',
  imports: [ButtonDirective, ExactTextComponent, PastButtonComponent, PastStripComponent, ScriptActionsComponent, ScriptAnswersComponent, ScriptTilesComponent, TextPaneComponent],
  template: `
    <div class="column" [class.with-strip]="hasStrip()">
      <swan-text-pane title="Text" [counted]="store.text()">
        <ng-container header>
          <swan-past-button screen="scripts" />
          <button swanButton type="button" [disabled]="!store.text()" (click)="store.setText('')">Clear</button>
        </ng-container>
        <swan-past-strip screen="scripts" />
        <swan-exact-text boxName="Text" [text]="store.text()" (textChange)="store.setText($event)" />
      </swan-text-pane>
      <swan-script-tiles />
      <swan-script-actions />
      <swan-script-answers />
    </div>
  `,
  styles: `
    :host { display: block; height: 100%; min-width: 0; min-height: 0; container: scripts / size; background: var(--swan-ground); }
    .column { --strip: 0px; --text-height: calc(160px + var(--strip)); display: flex; flex-direction: column; gap: 8px; height: 100%; padding: 10px; overflow: hidden; }
    /* The strip that shows which past attempt this is comes on top, so it takes nothing from the text. */
    .with-strip { --strip: 29px; }
    @container scripts (height < 700px) { .column { --text-height: calc(120px + var(--strip)); } }
    swan-text-pane { flex: none; height: var(--text-height); }
    swan-script-tiles { flex: none; max-height: max(100px, calc(100cqh - var(--text-height) - 270px)); }
    swan-script-answers { flex: 1 1 0; }
  `,
})
export class ScriptsScreen {
  protected readonly store = inject(ScriptsStore);
  private readonly past = inject(SWAN_PAST);
  protected readonly hasStrip = computed(() => this.past.inHand() !== null || this.past.problem() !== null);

  constructor() { void this.store.start(); }
}
