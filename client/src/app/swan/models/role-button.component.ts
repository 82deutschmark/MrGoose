/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Picks a model for one role in the table of models. The one that has the role is marked, and a second click lets it go.
 * SRP/DRY check: Pass - RoleButton in ModelsView.swift. The menus for the same picks are role-menu.component.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { ModelChoice, ModelRole } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { ModelsStore } from './models.store';
import { isSameModel } from './roles';

export const ROLE_NAMES: Record<ModelRole, string> = { main: 'Main', fallback: 'Fallback', translator: 'Translator' };

@Component({
  selector: 'swan-role-button',
  imports: [ButtonDirective],
  template: `
    @if (isChosen()) {
      <button type="button" class="chosen" aria-pressed="true" [title]="'In use. Click to stop using it as the ' + word() + ' model.'" (click)="models.pick(role(), null)"><span aria-hidden="true">{{ emoji() }}</span> {{ name() }}</button>
    } @else {
      <button swanButton type="button" aria-pressed="false" [attr.aria-label]="'Make ' + name()" [title]="'Use it as the ' + word() + ' model.'" (click)="models.pick(role(), choice())">{{ name() }}</button>
    }
  `,
  styles: `
    :host { display: inline-flex; justify-content: center; }
    .chosen { height: 20px; padding: 0 7px; border: 1.5px solid var(--swan-accent); border-radius: 5px; background: var(--swan-chip); font-size: 11px; white-space: nowrap; cursor: default; }
  `,
})
export class RoleButtonComponent {
  readonly role = input.required<ModelRole>();
  readonly choice = input.required<ModelChoice>();
  protected readonly models = inject(ModelsStore);
  protected readonly name = computed(() => ROLE_NAMES[this.role()]);
  protected readonly word = computed(() => this.name().toLowerCase());
  protected readonly emoji = computed(() => EMOJI[this.role()]);
  protected readonly isChosen = computed(() => isSameModel(this.models[this.role()](), this.choice()));
}
