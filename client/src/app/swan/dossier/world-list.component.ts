/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Every world of the dossier, under the name of its challenge, with the number of its scenarios. The left side of the screen.
 * SRP/DRY check: Pass - WorldList in DossierView.swift. The order is sortedWorlds, the keys are list-keys.
 */
import { Component, computed, input, output } from '@angular/core';
import type { World } from '../contracts';
import { EMOJI } from '../kit/emoji';
import { NameLabelComponent } from '../kit/name-label.component';
import { ListKeysDirective } from '../library/list-keys.directive';
import { sortedWorlds, titleOf } from './worlds';

@Component({
  selector: 'swan-world-list',
  imports: [ListKeysDirective, NameLabelComponent],
  template: `
    <div swanListKeys aria-label="Worlds">
      @for (challenge of challenges(); track challenge.name) {
        <h3>{{ challenge.name }}</h3>
        @for (world of challenge.worlds; track world.id) {
          <button type="button" role="option" [attr.aria-selected]="world.id === picked()" [tabindex]="world.id === picked() ? 0 : -1" [title]="titleOf(world)" (click)="pickedChange.emit(world.id)">
            <swan-name-label [emoji]="world.blackBox ? emoji.blackBox : emoji.wave" [text]="titleOf(world)" />
            <span class="count">{{ world.scenes.length }}</span>
          </button>
        }
      }
    </div>
  `,
  styles: `
    :host { display: block; min-height: 0; padding: 4px; overflow-y: auto; background: var(--swan-panel); }
    h3 { padding: 8px 6px 3px; color: var(--swan-quiet); font-size: 11px; }
    button { display: flex; align-items: center; gap: 6px; width: 100%; height: 24px; padding: 0 6px; border: 0; border-radius: 4px; background: none; text-align: left; cursor: default; }
    button:hover { background: var(--swan-ground); }
    button[aria-selected="true"] { background: var(--swan-chip); font-weight: 600; }
    swan-name-label { flex: 1; min-width: 0; }
    .count { color: var(--swan-quiet); font-size: 11px; font-weight: 400; font-variant-numeric: tabular-nums; }
  `,
})
export class WorldListComponent {
  readonly worlds = input.required<World[]>();
  readonly picked = input.required<string>();
  readonly pickedChange = output<string>();
  protected readonly emoji = EMOJI;
  protected readonly titleOf = titleOf;

  protected readonly challenges = computed(() => {
    const found = new Map<string, World[]>();
    for (const world of this.worlds()) found.set(world.challenge, [...(found.get(world.challenge) ?? []), world]);
    return [...found].map(([name, worlds]) => ({ name, worlds: sortedWorlds(worlds) }));
  });
}
