/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The one button that opens and closes the column of markers, for the bar of Arena and of Chat.
 * SRP/DRY check: Pass - MarkerToggle in MarkerBoardView.swift. Whether it is open is the store's.
 */
import { Component, computed, inject } from '@angular/core';
import { SWAN_DESK } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { MarkerStore } from './marker.store';

@Component({
  selector: 'swan-marker-toggle',
  imports: [ButtonDirective],
  template: `
    <button swanButton type="button" title="Show or hide every marker of this scenario, to click into your text" [attr.aria-pressed]="store.open()" [disabled]="!hasScenario()" (click)="store.toggle()">
      <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M6 2.5c-1.6 0-2 .7-2 2v1.6C4 7.300 3.500 8 2.300 8 3.500 8 4 8.700 4 9.900v1.600c0 1.300.4 2 2 2M10 2.500c1.600 0 2 .7 2 2v1.600c0 1.200.5 1.900 1.700 1.900-1.200 0-1.700.7-1.700 1.900v1.600c0 1.300-.4 2-2 2" /></svg>
      Markers
    </button>
  `,
  styles: `
    :host { display: inline-flex; flex: none; }
    svg { fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
    button[aria-pressed="true"]:enabled { border-color: var(--swan-accent); background: color-mix(in srgb, var(--swan-accent) 14%, var(--swan-panel)); color: var(--swan-accent); }
  `,
})
export class MarkerToggleComponent {
  protected readonly store = inject(MarkerStore);
  private readonly desk = inject(SWAN_DESK);
  protected readonly hasScenario = computed(() => this.store.tagOn(this.desk.screen() === 'chat' ? 'chat' : 'arena') !== null);
}
