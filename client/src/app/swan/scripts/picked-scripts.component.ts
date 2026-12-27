/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The picked scripts in one line that scrolls sideways, each with the language it will be translated into. The lit one is
 *          the one Google's button is for; a click on another lights that one. Ported from PickedRow and PickedChip in
 *          ScriptsView.swift.
 * SRP/DRY check: Pass - shows the picks and passes clicks on. What a pick means is scripts.store.ts.
 */
import { Component, computed, inject } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { ChipComponent } from '../kit/chip.component';
import { MenuComponent } from '../kit/menu.component';
import { labelOf } from './script-languages';
import { ScriptsStore } from './scripts.store';

@Component({
  selector: 'swan-picked-scripts',
  imports: [ButtonDirective, ChipComponent, MenuComponent],
  template: `
    @if (!chips().length) { <span class="quiet">Click a script to pick it.</span> }
    <div #line class="chips" (wheel)="line.scrollLeft += $event.deltaY">
      @for (chip of chips(); track chip.script.id) {
        @if (chip.languages.length > 1) {
          <swan-menu class="plain" [label]="'Language for ' + chip.script.name + ', now ' + chip.label" [entries]="chip.languages" (picked)="store.choose($event, chip.script)">
            <swan-chip [lit]="chip.isLit">{{ chip.label }} ▾</swan-chip>
          </swan-menu>
        } @else if (chip.languages.length) {
          <button type="button" [attr.aria-pressed]="chip.isLit" (click)="store.light(chip.script)"><swan-chip [lit]="chip.isLit">{{ chip.label }}</swan-chip></button>
        } @else {
          <swan-chip class="quiet">{{ chip.label }}</swan-chip>
        }
      }
    </div>
    <button swanButton type="button" (click)="store.pickAll()">Pick All</button>
    <button swanButton type="button" [disabled]="!store.picked().length" (click)="store.pickNone()">Pick None</button>
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 8px; height: 22px; min-width: 0; }
    .chips { display: flex; flex: 1 1 0; align-items: center; gap: 5px; min-width: 0; overflow: auto hidden; scrollbar-width: none; }
    .chips::-webkit-scrollbar { display: none; }
    .chips > * { flex: none; }
    .chips > button { padding: 0; border: 0; border-radius: 5px; background: none; cursor: default; outline-offset: -2px; }
    .quiet { color: var(--swan-quiet); }
  `,
})
export class PickedScriptsComponent {
  protected readonly store = inject(ScriptsStore);
  protected readonly chips = computed(() => this.store.pickedScripts().map(script => {
    const language = this.store.languageOf(script);
    return {
      script, isLit: script === this.store.lit()?.script,
      label: language ? labelOf(script, language) : `${script.name}: respell only`,
      languages: this.store.languagesOf(script).map(({ code, label }): MenuEntry => ({ kind: 'item', id: code, label })),
    };
  }));
}
