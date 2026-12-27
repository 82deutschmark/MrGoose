/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The card at the foot of the sidebar: the main model, its fallback and the translator, whether each is there, and a way to pick
 *          them. It is on every screen, so it also starts the one look at the models that each launch makes.
 * SRP/DRY check: Pass - ModelCard.swift. Which models are picked is models.store.ts, the menus are role-menus.component.ts.
 */
import { Component, computed, inject, input, signal } from '@angular/core';
import type { ModelRole } from '../contracts';
import { SWAN_DESK, SWAN_SHELL } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { PopoverComponent } from '../kit/popover.component';
import { ModelsStore } from './models.store';
import { PresenceDotComponent } from './presence-dot.component';
import { RoleMenusComponent } from './role-menus.component';
import { PRESENCE_WORDS } from './roles';
import { ServersStore } from './servers.store';

const WORDS: Record<ModelRole, string> = { main: 'Main model', fallback: 'Fallback', translator: 'Translator' };

@Component({
  selector: 'swan-model-card',
  imports: [ButtonDirective, PopoverComponent, PresenceDotComponent, RoleMenusComponent],
  host: { '[class.narrow]': 'narrow()' },
  template: `
    <button #face class="face" type="button" aria-haspopup="dialog" [attr.aria-expanded]="isOpen()" title="Your main model and the one that steps in for it. Click to choose." (click)="toggle()">
      @for (line of lines(); track line.role) {
        <span class="line" [attr.aria-label]="line.words"><span class="emoji" aria-hidden="true">{{ line.emoji }}</span>@if (line.presence) { <swan-presence-dot [presence]="line.presence" /> }<span class="name" [class.none]="!line.choice">{{ line.choice?.name ?? 'None' }}</span></span>
      } @empty { <span class="none">{{ narrow() ? emoji : 'No model yet, optional' }}</span> }
    </button>
    @if (!lines().length && !narrow()) { <button class="set-up" swanButton type="button" title="Opens Set Up, which goes through it step by step." (click)="shell.openPanel('setUp')">Set Up…</button> }
    <swan-popover [open]="isOpen()" [anchor]="face" [width]="340" (openChange)="isOpen.set($event)">
      <div class="picker">
        @if (hasNothing()) { <p>No models found. You need a program that runs them, such as LM Studio, on this computer or another of your machines. All Models shows where to add one.</p> }
        <swan-role-menus />
        <p class="none">Used by Chat, the Arena and Scripts. The fallback is asked only if the main model does not answer. The translator is a small fast model that Scripts asks first; without one it asks the main model.</p>
        <button swanButton type="button" (click)="showAll()">All Models</button>
      </div>
    </swan-popover>
  `,
  styles: `
    :host { display: block; margin: 8px; border-radius: 6px; background: var(--swan-chip); font-size: 11px; }
    .face { display: flex; flex-direction: column; gap: 3px; width: 100%; padding: 6px 7px; border: 0; border-radius: 6px; background: none; text-align: left; cursor: default; }
    .face:hover { background: color-mix(in srgb, var(--swan-key-edge) 30%, transparent); }
    .line { display: flex; align-items: center; gap: 4px; min-width: 0; width: 100%; }
    .emoji { flex: none; width: 14px; font-size: 10px; text-align: center; }
    .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .none { color: var(--swan-quiet); }
    .set-up { margin: 0 7px 6px; }
    .picker { display: flex; flex-direction: column; gap: 10px; padding: 12px; }
    .picker > button { align-self: flex-start; }
    p { margin: 0; }
    :host(.narrow) .name { display: none; }
    :host(.narrow) .face { align-items: center; }
    :host(.narrow) .line { justify-content: center; }
  `,
})
export class ModelCardComponent {
  readonly narrow = input.required<boolean>();
  protected readonly models = inject(ModelsStore);
  private readonly servers = inject(ServersStore);
  private readonly desk = inject(SWAN_DESK);
  protected readonly shell = inject(SWAN_SHELL);
  protected readonly isOpen = signal(false);
  protected readonly emoji = '🧠';

  protected readonly lines = computed(() => {
    const roles = (['main', 'fallback', 'translator'] as const).map(role => ({ role, choice: this.models[role]() }));
    if (roles.every(one => !one.choice)) return [];
    // The translator is optional even here, so it has a line only when there is one.
    return roles.filter(one => one.role !== 'translator' || one.choice).map(({ role, choice }) => {
      const presence = choice && this.models.presenceOf(choice);
      return { role, choice, presence, emoji: EMOJI[role], words: [WORDS[role], choice?.name ?? 'None', presence && PRESENCE_WORDS[presence]].filter(Boolean).join(', ') };
    });
  });
  /** Every server was asked, and nobody has a model. */
  protected readonly hasNothing = computed(() => this.servers.isKnown() && !this.models.choices().length && this.servers.servers().every(server => this.servers.stateOf(server.url).state !== 'checking'));

  constructor() { void this.models.start(); }

  protected toggle(): void {
    this.isOpen.update(isOpen => !isOpen);
    if (this.isOpen()) void this.models.refresh();
  }

  protected showAll(): void {
    this.isOpen.set(false);
    this.desk.show('models');
  }
}
