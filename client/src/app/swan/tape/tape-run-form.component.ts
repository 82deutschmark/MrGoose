/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The form of the agent's own run on Tape: the example, how its tools are named, and its calls one under the other.
 * SRP/DRY check: Pass - TapeRunForm and TapeCallRow in TapeView.swift. What a change does to a run is tape-run.ts.
 */
import { Component, computed, inject } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { IconComponent } from '../kit/icon.component';
import { MenuComponent } from '../kit/menu.component';
import { PastButtonComponent } from '../past/past-button.component';
import { PastStripComponent } from '../past/past-strip.component';
import { TapeFieldComponent } from './tape-field.component';
import { TapeAboutComponent, TapePresetsComponent } from './tape-presets.component';
import { NAMINGS, hasBadArguments, renamed, withCall, withMoved, withoutCall, type TapeCall } from './tape-run';
import { TapeSectionComponent } from './tape-section.component';
import { TapeStore } from './tape.store';

@Component({
  selector: 'swan-tape-run-form',
  imports: [ButtonDirective, IconComponent, MenuComponent, PastButtonComponent, PastStripComponent, TapeAboutComponent, TapeFieldComponent, TapePresetsComponent, TapeSectionComponent],
  template: `
    @if (store.run(); as run) {
      <swan-tape-section title="Preset and tool names" [emoji]="emoji.preset">
        <swan-tape-presets />
        <swan-tape-field label="Tool names"><swan-menu label="Tool names" [entries]="namings()" (picked)="setNaming($event)">{{ run.naming }}</swan-menu></swan-tape-field>
        <swan-tape-about />
      </swan-tape-section>

      <swan-tape-section title="Tool calls" [emoji]="emoji.steps">
        <ng-container ngProjectAs="[buttons]">
          <swan-past-button screen="tape" />
          <button swanButton type="button" (click)="store.addCall()">Add</button>
        </ng-container>
        <swan-past-strip screen="tape" />
        @for (call of run.calls; track call.id) {
          <div class="entry" [attr.data-tape-row]="call.id">
            <div class="head">
              <swan-tape-field [label]="$index + 1 + '. Tool'" [help]="call.id" [text]="call.name" (textChange)="edit(call.id, { name: $event })" />
              <button swanButton look="plain" type="button" title="Move up" aria-label="Move up" [disabled]="$first" (click)="move(call.id, -1)"><swan-icon class="up" name="chevron-down" [size]="12" /></button>
              <button swanButton look="plain" type="button" title="Move down" aria-label="Move down" [disabled]="$last" (click)="move(call.id, 1)"><swan-icon name="chevron-down" [size]="12" /></button>
              <button swanButton look="plain" type="button" title="Remove" aria-label="Remove" (click)="remove(call.id)"><swan-icon name="trash" [size]="13" /></button>
            </div>
            <swan-tape-field label="Arguments" grows="field" [text]="call.arguments" (textChange)="edit(call.id, { arguments: $event })" />
            @if (isBad(call)) { <p><swan-icon name="warning" [size]="12" />Not a JSON object. It stays as you typed it, and goes into the JSON as plain text.</p> }
            <swan-tape-field label="Output" grows="lines" [most]="200" [text]="call.output" (textChange)="edit(call.id, { output: $event })" />
          </div>
        }
      </swan-tape-section>
    }
  `,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
    .entry { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; padding: 6px; border-radius: 5px; background: var(--swan-ground); }
    .head { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .up { transform: rotate(180deg); }
    p { display: flex; gap: 5px; padding-left: 78px; color: var(--swan-problem); }
  `,
})
export class TapeRunFormComponent {
  protected readonly store = inject(TapeStore);
  protected readonly emoji = EMOJI;
  protected readonly isBad = hasBadArguments;
  protected readonly namings = computed<MenuEntry[]>(() => NAMINGS.map(naming => ({ kind: 'item', id: naming, label: naming, ticked: naming === this.store.run()?.naming })));

  protected setNaming(picked: string): void {
    const naming = NAMINGS.find(one => one === picked);
    if (naming) this.store.editRun(run => renamed(run, naming));
  }
  protected edit(id: string, change: Partial<Omit<TapeCall, 'id'>>): void { this.store.editRun(run => withCall(run, id, change)); }
  protected move(id: string, by: number): void { this.store.editRun(run => withMoved(run, id, by)); }
  protected remove(id: string): void { this.store.editRun(run => withoutCall(run, id)); }
}
