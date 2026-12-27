/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The menu of Tape's examples in its three groups, and the words about the chosen one, which say how to get the others. Both
 *          forms of the screen have them.
 * SRP/DRY check: Pass - TapePresets and TapeAbout in TapeView.swift. The examples are the store's.
 */
import { Component, computed, inject } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { MenuComponent } from '../kit/menu.component';
import { TapeFieldComponent } from './tape-field.component';
import { KIND_TITLES } from './tape-shelf';
import { TapeStore } from './tape.store';

@Component({
  selector: 'swan-tape-presets',
  imports: [MenuComponent, TapeFieldComponent],
  template: `
    <swan-tape-field label="Preset">
      <swan-menu label="Preset" [entries]="entries()" [help]="name()" (picked)="store.choose($event)"><span class="name">{{ name() }}</span></swan-menu>
    </swan-tape-field>
  `,
  styles: `
    :host { display: flex; flex: 1; min-width: 0; }
    .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  `,
})
export class TapePresetsComponent {
  protected readonly store = inject(TapeStore);
  protected readonly name = computed(() => this.store.examples().find(example => example.id === this.store.picked())?.label ?? '');
  protected readonly entries = computed<MenuEntry[]>(() => KIND_TITLES.flatMap(([kind, label]) => {
    const items = this.store.examples().filter(example => example.kind === kind)
      .map(example => ({ kind: 'item', id: example.id, label: example.label, ticked: example.id === this.store.picked() }) as const);
    return items.length ? [{ kind: 'heading', label } as const, ...items] : [];
  }));
}

@Component({
  selector: 'swan-tape-about',
  template: `{{ text() }}`,
  styles: `
    :host { display: block; color: var(--swan-quiet); white-space: pre-line; user-select: text; }
    :host:empty { display: none; }
  `,
})
export class TapeAboutComponent {
  private readonly store = inject(TapeStore);
  protected readonly text = computed(() => [
    this.store.about(),
    this.store.hasWorlds() ? '' : 'Open a challenge on the Arena screen once, and its white box worlds get examples here too.',
  ].filter(Boolean).join('\n'));
}
