/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The menu for one role: none, or any model that is there, by where it comes from. One that was picked and is not there now
 *          stays in the list and says so. Used on the model card, in Set Up and wherever else a role is picked.
 * SRP/DRY check: Pass - RolePicker in ModelCard.swift. The buttons for the same picks in the table are role-button.component.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { MenuEntry, ModelChoice, ModelRole } from '../contracts';
import { EMOJI } from '../kit/emoji';
import { MenuComponent } from '../kit/menu.component';
import { NameLabelComponent } from '../kit/name-label.component';
import { CLAUDE_SOURCE, ClaudeStateStore } from './claude-state.store';
import { ModelsStore } from './models.store';
import { OpenCodeStateStore } from './opencode-state.store';
import { ROLE_NAMES } from './role-button.component';
import { PRESENCE_WORDS, isOnDisk, isSameModel, modelId } from './roles';
import { ServersStore } from './servers.store';

const NONE = 'none';

@Component({
  selector: 'swan-role-menu',
  imports: [MenuComponent, NameLabelComponent],
  template: `
    <swan-name-label [emoji]="emoji()" [text]="name()" />
    <swan-menu [label]="name() + ', ' + shown()" [entries]="entries()" (picked)="pick($event)"><span class="shown" [title]="shown()">{{ shown() }}</span></swan-menu>
  `,
  styleUrl: './role-lines.css',
})
export class RoleMenuComponent {
  readonly role = input.required<ModelRole>();
  private readonly models = inject(ModelsStore);
  private readonly servers = inject(ServersStore);
  private readonly claude = inject(ClaudeStateStore);
  private readonly openCode = inject(OpenCodeStateStore);
  protected readonly name = computed(() => ROLE_NAMES[this.role()]);
  protected readonly emoji = computed(() => EMOJI[this.role()]);

  private readonly chosen = computed(() => this.models[this.role()]());
  /** Said with the name when it is not in the list now. */
  private readonly missing = computed(() => {
    const chosen = this.chosen();
    return chosen && !this.models.choices().some(one => isSameModel(one, chosen)) ? `${chosen.name} (${PRESENCE_WORDS[this.models.presenceOf(chosen)]})` : null;
  });
  private readonly groups = computed(() => [
    { name: CLAUDE_SOURCE, models: this.claude.choices().map(choice => ({ choice, label: choice.name })) },
    ...this.servers.servers().map(server => ({ name: server.name, models: this.servers.choicesOf(server).map(({ choice, model }) => ({ choice, label: isOnDisk(model) ? `${choice.name} (on disk)` : choice.name })) })),
    ...this.openCode.groups().map(({ name, models }) => ({ name: `OpenCode, ${name}`, models: models.map(({ choice }) => ({ choice, label: choice.name })) })),
  ].filter(group => group.models.length));

  protected readonly shown = computed(() => {
    const chosen = this.chosen();
    if (!chosen) return 'None';
    // By its id, because a server can be renamed after its model was picked.
    return this.missing() ?? this.groups().flatMap(group => group.models).find(one => isSameModel(one.choice, chosen))?.label ?? chosen.name;
  });
  protected readonly entries = computed<MenuEntry[]>(() => {
    const chosen = this.chosen(), missing = this.missing();
    const item = (choice: ModelChoice, label: string): MenuEntry => ({ kind: 'item', id: modelId(choice), label, ticked: isSameModel(choice, chosen) });
    return [
      { kind: 'item', id: NONE, label: 'None', ticked: !chosen }, ...(chosen && missing ? [item(chosen, missing)] : []),
      ...this.groups().flatMap(group => [{ kind: 'heading', label: group.name } as MenuEntry, ...group.models.map(one => item(one.choice, one.label))]),
    ];
  });

  protected pick(id: string): void {
    if (id === NONE) { this.models.pick(this.role(), null); return; }
    const choice = this.models.choices().find(one => modelId(one) === id);
    if (choice) this.models.pick(this.role(), choice);
  }
}
