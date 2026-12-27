/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: "Put in Page" with a list of the page's boxes, for a text whose answer does not say which box it is for.
 * SRP/DRY check: Pass - PutMenu in ChatTranscript.swift. Filling is chat-arena.store.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { MenuComponent } from '../kit/menu.component';
import { ChatArenaStore } from './chat-arena.store';

@Component({
  selector: 'swan-put-menu',
  imports: [MenuComponent],
  template: `@if (entries().length) { <swan-menu help="Fills a box on the page. Pressing Send there stays yours." [entries]="entries()" [disabled]="arena.isBusy()" (picked)="arena.put([{ target: { field: $event }, text: text() }])">Put in Page</swan-menu> }`,
  styles: `:host { display: inline-flex; flex: none; } :host:empty { display: none; }`,
})
export class PutMenuComponent {
  readonly text = input.required<string>();
  protected readonly arena = inject(ChatArenaStore);
  protected readonly entries = computed<MenuEntry[]>(() => this.arena.boxes().map(({ box, name }) => ({ kind: 'item', id: box, label: name })));
}
