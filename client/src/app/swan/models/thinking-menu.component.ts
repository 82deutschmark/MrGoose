/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: How much a model may think: what its server says it can do, or plain on and off where it does not say. One setting for every
 *          model. While Claude is the one asked there is no "Off", because Claude Code cannot be told that.
 * SRP/DRY check: Pass - ThinkingPicker in ModelCard.swift. The choices are worked out in roles.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { MenuEntry, ModelChoice, Thinking } from '../contracts';
import { MenuComponent } from '../kit/menu.component';
import { ModelsStore } from './models.store';
import { thinkingChoices } from './roles';

@Component({
  selector: 'swan-thinking-menu',
  imports: [MenuComponent],
  template: `<swan-menu [class.plain]="plain()" [label]="'Thinking, ' + shown()" help="How much the model may think before it answers. Automatic leaves it to the model." [entries]="entries()" (picked)="pick($event)">{{ shown() }}</swan-menu>`,
  styles: `:host { display: inline-flex; min-width: 0; }`,
})
export class ThinkingMenuComponent {
  /** Whose levels are offered. */
  readonly model = input.required<ModelChoice | null>();
  /** Without a frame, as in the strip under Chat's box. */
  readonly plain = input(false);
  private readonly models = inject(ModelsStore);

  private readonly choices = computed(() => {
    const model = this.model(), kept = this.models.thinking(), isClaude = model?.route.kind === 'claude';
    // An "off" kept for another model goes out to Claude as low, so that is what the menu shows.
    return { now: isClaude && kept === 'off' ? 'low' : kept, list: thinkingChoices(isClaude && kept === 'off' ? 'low' : kept, this.models.levelsOf(model)) };
  });
  protected readonly shown = computed(() => { const { now, list } = this.choices(); return list.find(one => one.id === now)?.label ?? ''; });
  protected readonly entries = computed<MenuEntry[]>(() => this.choices().list.map(({ id, label }) => ({ kind: 'item', id, label, ticked: id === this.choices().now })));

  protected pick(id: string): void { this.models.setThinking(id as Thinking); }
}
