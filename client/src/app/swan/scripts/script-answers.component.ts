/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The answers on Scripts, newest first, side by side where there is room, with Copy All and Close All over them.
 *          Ported from AnswerList in ScriptsView.swift.
 * SRP/DRY check: Pass - the list. One card is answer-card.component.ts, the cards are script-answers.store.ts.
 */
import { Component, inject } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { copyText } from '../kit/copy';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { AnswerCardComponent } from './answer-card.component';
import { ScriptAnswersStore } from './script-answers.store';
import { ScriptsStore } from './scripts.store';

@Component({
  selector: 'swan-script-answers',
  imports: [AnswerCardComponent, ButtonDirective, PaneHeaderComponent, ProblemBarComponent],
  template: `
    <swan-pane-header title="Answers">
      <button swanButton type="button" [disabled]="!answers.list().length" (click)="copy(answers.everything())">Copy All</button>
      <button swanButton type="button" [disabled]="!answers.list().length" (click)="answers.closeAll()">Close All</button>
    </swan-pane-header>
    <swan-problem-bar [text]="store.problem()" />
    <div class="cards">
      @for (answer of answers.list(); track answer.id) {
        <swan-answer-card [answer]="answer" (copied)="copy($event)" (closed)="answers.close(answer.id)" />
      } @empty {
        <p>Respellings and translations appear here, newest first.</p>
      }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
    .cards { display: grid; flex: 1 1 0; grid-template-columns: repeat(auto-fill, minmax(min(420px, 100%), 1fr)); align-content: start; align-items: start; gap: 8px; min-height: 0; overflow: hidden auto; }
    p { grid-column: 1 / -1; padding: 24px 8px; color: var(--swan-quiet); text-align: center; }
  `,
})
export class ScriptAnswersComponent {
  protected readonly answers = inject(ScriptAnswersStore);
  protected readonly store = inject(ScriptsStore);

  protected async copy(text: string): Promise<void> {
    if (!await copyText(text)) this.store.say('Windows refused the clipboard. Try again.');
  }
}
