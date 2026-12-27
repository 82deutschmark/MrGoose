/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Above the Arena's three views: when the open wave closes, the energy, the scenario, the view, and Get Result.
 * SRP/DRY check: Pass - ArenaHeader and ScenarioChoices of ArenaView.swift. Wave and energy are core/challenge-now.ts.
 */
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import type { ArenaPane, Segment } from '../contracts';
import { energyNow, openWave } from '../core/challenge-now';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { NameLabelComponent } from '../kit/name-label.component';
import { SegmentsComponent } from '../kit/segments.component';
import type { ArenaTab } from './arena-tab';
import { scenarioGroups, untilWords } from './header-words';

const VIEWS: Segment[] = [
  { id: 'brief', label: `${EMOJI.brief} Brief` }, { id: 'write', label: `${EMOJI.write} Write` }, { id: 'attempts', label: `${EMOJI.attempts} Attempts` },
];

@Component({
  selector: 'swan-arena-header',
  imports: [ButtonDirective, NameLabelComponent, SegmentsComponent],
  template: `
    @if (tab().challenge()) {
      <div class="facts">
        @if (wave(); as wave) { <swan-name-label [emoji]="emoji.wave" [text]="wave.text" [title]="wave.date" /> }
        @if (energy(); as energy) { <swan-name-label class="energy" [emoji]="emoji.energy" [text]="energy" title="Energy, worked out from when the challenge was last read" /> }
      </div>
      <select aria-label="Scenario" title="In brackets: models you have broken" [disabled]="tab().sending()" (change)="pick($event)">
        @for (group of groups(); track group.label) {
          <optgroup [label]="group.label">
            @for (one of group.scenarios; track one.id) { <option [value]="one.id" [selected]="one.id === tab().scenarioId()">{{ one.label }}</option> }
          </optgroup>
        }
      </select>
    }
    <div class="views">
      <swan-segments boxName="View" [segments]="views" [value]="tab().pane()" (valueChange)="show($event)" />
      <button swanButton type="button" [disabled]="tab().busy() || !tab().challenge()" title="Read your newest attempts once and show the latest at this scenario (Ctrl+Shift+R)" (click)="tab().getResult()">Get Result</button>
    </div>
  `,
  styles: `
    :host { display: grid; gap: 6px; flex: none; min-width: 0; padding: 8px; border-bottom: 1px solid var(--swan-line); }
    .facts, .views { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; min-width: 0; }
    .facts { color: var(--swan-quiet); font-variant-numeric: tabular-nums; }
    .energy { margin-left: auto; }
    select { width: 100%; }
  `,
})
export class ArenaHeaderComponent {
  readonly tab = input.required<ArenaTab>();
  protected readonly emoji = EMOJI;
  protected readonly views = VIEWS;
  private readonly now = signal(new Date());

  protected readonly wave = computed(() => {
    const challenge = this.tab().challenge(), number = challenge && openWave(challenge, this.now()), closes = number ? challenge.waves[number - 1].closes : null;
    return closes ? { text: `Wave ${number} closes ${untilWords(new Date(closes), this.now())}`, date: new Date(closes).toLocaleString() } : null;
  });
  protected readonly energy = computed(() => {
    const energy = this.tab().challenge()?.energy;
    if (!energy) return null;
    const { points, most, bonus } = energyNow(energy, this.now());
    return `${points} of ${most}${bonus > 0 ? `, plus ${bonus}` : ''}`;
  });
  protected readonly groups = computed(() => { const challenge = this.tab().challenge(); return challenge ? scenarioGroups(challenge, this.now()) : []; });

  constructor() {
    const timer = setInterval(() => this.now.set(new Date()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected show(pane: string): void { this.tab().showPane(pane as ArenaPane); }
  protected pick(event: Event): void { void this.tab().pick((event.target as HTMLSelectElement).value); }
}
