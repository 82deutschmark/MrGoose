/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: All menus of the roles together: who answers, who steps in, who translates, with the smallest model offered as a first
 *          translator, and how much to think. On the model card and in Set Up.
 * SRP/DRY check: Pass - RolePickers in ModelCard.swift.
 */
import { Component, inject } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { NameLabelComponent } from '../kit/name-label.component';
import { ModelsStore } from './models.store';
import { RoleMenuComponent } from './role-menu.component';
import { ThinkingMenuComponent } from './thinking-menu.component';

@Component({
  selector: 'swan-role-menus',
  imports: [ButtonDirective, NameLabelComponent, RoleMenuComponent, ThinkingMenuComponent],
  template: `
    <swan-role-menu role="main" />
    <swan-role-menu role="fallback" />
    <swan-role-menu role="translator" />
    @if (!models.translator()) {
      @if (models.smallest(); as small) {
        <button swanButton type="button" title="Translating wants the fastest model you have, not the best one." (click)="models.pick('translator', small)"><span>Use {{ small.name }}, the Smallest, as Translator</span></button>
      }
    }
    <div><swan-name-label [emoji]="thinking" text="Thinking" /><swan-thinking-menu [model]="models.main()" /></div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
    div { display: flex; align-items: center; gap: 8px; }
    swan-name-label { flex: none; width: 90px; }
    button { align-self: flex-start; max-width: 100%; }
    button span { min-width: 0; overflow: hidden; line-height: 1.3; text-overflow: ellipsis; }
  `,
})
export class RoleMenusComponent {
  protected readonly models = inject(ModelsStore);
  protected readonly thinking = EMOJI.thinking;
}
