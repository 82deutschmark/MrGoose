/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Tone screen: your message on the left, the people and one slider for each habit in the middle, and the text as that
 *          person would have typed it on the right.
 * SRP/DRY check: Pass - ToneView.swift, layout only; state is tone.store.ts, the middle is tone-controls.component.ts.
 */
import { Component, DestroyRef, inject } from '@angular/core';
import { CopyButtonComponent } from '../board/copy-button.component';
import { undoKeys } from '../board/screen-undo';
import { PutBackComponent } from '../desk/put-back.component';
import { SendMenuComponent } from '../desk/send-menu.component';
import { SWAN_PAST, SWAN_SHELL } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { ExactTextComponent } from '../kit/exact-text.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { TextPaneComponent } from '../kit/text-pane.component';
import { PastButtonComponent } from '../past/past-button.component';
import { PastStripComponent } from '../past/past-strip.component';
import { ToneControlsComponent } from './tone-controls.component';
import { ToneStore } from './tone.store';

@Component({
  selector: 'swan-tone-screen',
  imports: [ButtonDirective, CopyButtonComponent, ExactTextComponent, PastButtonComponent, PastStripComponent, ProblemBarComponent, PutBackComponent, SendMenuComponent, TextPaneComponent, ToneControlsComponent],
  template: `
    @if (past.inHand() || past.problem()) { <swan-past-strip screen="tone" /> }
    <div class="columns">
      <swan-text-pane title="Message" [counted]="store.input()">
        <ng-container header>
          <swan-past-button screen="tone" />
          <button swanButton type="button" [disabled]="!store.input()" (click)="store.setInput('')">Clear</button>
        </ng-container>
        <swan-exact-text boxName="Message" [text]="store.input()" (textChange)="store.setInput($event)" />
      </swan-text-pane>
      <swan-tone-controls />
      <swan-text-pane title="Toned" [counted]="store.output()">
        <ng-container header>
          <swan-send-menu screen="tone" [text]="store.output()" />
          <swan-put-back screen="tone" [text]="store.output()" />
          <swan-copy-button help="Copy the result" [text]="store.output()" />
        </ng-container>
        <swan-problem-bar [text]="store.problem()" />
        <swan-exact-text boxName="Toned" [text]="store.output()" [editable]="false" />
      </swan-text-pane>
    </div>
  `,
  styles: `
    :host { display: flex; box-sizing: border-box; flex-direction: column; gap: 6px; height: 100%; min-width: 0; min-height: 0; padding: 8px; overflow: hidden; background: var(--swan-ground); }
    .columns { display: grid; flex: 1 1 0; grid-template-columns: minmax(0, 1fr) 264px minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); gap: 8px; min-height: 0; }
    swan-text-pane { container: pane / inline-size; }
    swan-problem-bar { flex: 0 1 auto; min-height: 0; overflow: hidden; }
  `,
})
export class ToneScreen {
  protected readonly store = inject(ToneStore);
  protected readonly past = inject(SWAN_PAST);

  constructor() {
    const release = inject(SWAN_SHELL).keys(undoKeys(this.store));
    inject(DestroyRef).onDestroy(() => {
      release();
      this.store.forgetUndo();
    });
    this.store.start();
  }
}
