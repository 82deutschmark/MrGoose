/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One respelling or translation: what it is, how it was made, its buttons, and the text the way it is read, from the
 *          right, in columns, or from the left. Ported from AnswerCard and AnswerText in ScriptsView.swift.
 * SRP/DRY check: Pass - looks only. The text boxes, Put Back and Send To are the shared ones.
 */
import { Component, computed, inject, input, output } from '@angular/core';
import { PutBackComponent } from '../desk/put-back.component';
import { SendMenuComponent } from '../desk/send-menu.component';
import { SWAN_DESK } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { CardComponent } from '../kit/card.component';
import { ColumnsTextComponent } from '../kit/columns-text.component';
import { ExactTextComponent } from '../kit/exact-text.component';
import { IconComponent } from '../kit/icon.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { nameOfAnswer, type ScriptAnswer } from './script-answers.store';
import { columnLanguage } from './script-languages';

@Component({
  selector: 'swan-answer-card',
  imports: [ButtonDirective, CardComponent, ColumnsTextComponent, ExactTextComponent, IconComponent, ProblemBarComponent, PutBackComponent, SendMenuComponent],
  template: `
    <swan-card>
      <div class="top">
        <h3>{{ name() }}</h3>
        <span class="maker" [title]="answer().maker">{{ answer().maker }}</span>
        @if (answer().working) { <span class="spinner" role="status" aria-label="Working"></span> }
        <span class="buttons">
          <swan-put-back screen="scripts" [text]="answer().text" [origin]="origin()" />
          <swan-send-menu screen="scripts" [text]="answer().text" [origin]="origin()" />
          <button swanButton type="button" [disabled]="!answer().text" (click)="copied.emit(answer().text)">Copy</button>
          <button swanButton type="button" aria-label="Close" title="Close" [disabled]="answer().working" (click)="closed.emit()"><swan-icon name="cross" [size]="10" /></button>
        </span>
      </div>
      @if (answer().text) {
        <div class="text" [class.columns]="isColumns()">
          @if (isColumns()) {
            <swan-columns-text [attr.lang]="columnLanguage()" [text]="answer().text" [firstAtRight]="answer().script.id !== 'Mong'" />
          } @else {
            <swan-exact-text font="plain" [boxName]="name()" [text]="answer().text" [editable]="false" [rightToLeft]="answer().script.reading === 'rightToLeft'" [tallest]="200" />
          }
        </div>
      }
      <swan-problem-bar [text]="answer().problem" />
    </swan-card>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .top { display: flex; align-items: center; gap: 6px; min-width: 0; }
    h3 { flex: 0 1 auto; min-width: 40px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .maker { flex: 0 100 auto; min-width: 0; overflow: hidden; color: var(--swan-quiet); text-overflow: ellipsis; white-space: nowrap; }
    .buttons { display: flex; flex: none; align-items: center; gap: 6px; margin-left: auto; }
    .text { --swan-box-size: 17px; margin-top: 6px; overflow: hidden; border-radius: 5px; background: var(--swan-text-box); }
    .columns { height: 170px; }
    .spinner { flex: none; width: 10px; height: 10px; border: 1.5px solid var(--swan-line); border-top-color: var(--swan-control); border-radius: 50%; animation: turn .8s linear infinite; }
    @keyframes turn { to { transform: rotate(1turn); } }
    @media (prefers-reduced-motion: reduce) { .spinner { animation-duration: 4s; } }
  `,
})
export class AnswerCardComponent {
  readonly answer = input.required<ScriptAnswer>();
  readonly copied = output<string>();
  readonly closed = output<void>();
  private readonly desk = inject(SWAN_DESK);

  protected readonly name = computed(() => nameOfAnswer(this.answer()));
  protected readonly isColumns = computed(() => this.answer().script.reading === 'topToBottom');
  protected readonly columnLanguage = computed(() => columnLanguage(this.answer().script, this.answer().language));
  /** A respelling follows the text on screen, so it belongs wherever that does. */
  protected readonly origin = computed(() => (this.answer().language ? this.answer().origin : this.desk.origin('scripts')));
}
