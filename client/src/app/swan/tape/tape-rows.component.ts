/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The two lists of an OpenClaw transcript on Tape: the chat messages the bot skipped, and the tool steps. Both can be folded away.
 *          The engine takes a tool input that is no JSON object without a word, so what it makes of one is said here.
 * SRP/DRY check: Pass - TapeHistoryRow and TapeStepRow in TapeView.swift. The sentence about an input is tools/tape-config.ts's.
 */
import { Component, inject, input } from '@angular/core';
import { inputProblem } from '../../tools/tape-config';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { IconComponent } from '../kit/icon.component';
import { TapeFieldComponent } from './tape-field.component';
import type { TapeForm } from './tape-form';
import { TapeSectionComponent } from './tape-section.component';
import { TapeStore } from './tape.store';

/** A hundred years. Far beyond that the engine writes a date that is none, without a word. */
const MOST_MINUTES = 52_560_000;

@Component({
  selector: 'swan-tape-rows',
  imports: [ButtonDirective, IconComponent, TapeFieldComponent, TapeSectionComponent],
  template: `
    <swan-tape-section title="Skipped chat history" [emoji]="emoji.history" [count]="form().history.length" [open]="store.historyOpen()" (openChange)="store.historyOpen.set($event)">
      <button buttons swanButton type="button" (click)="store.addHistory()">Add</button>
      @for (entry of form().history; track entry.id) {
        <div class="entry" [attr.data-tape-row]="entry.id">
          <div class="pair">
            <swan-tape-field label="Name" [text]="entry.displayName" (textChange)="store.editHistory(entry.id, { displayName: $event })" />
            <swan-tape-field label="Username" [text]="entry.username" (textChange)="store.editHistory(entry.id, { username: $event })" />
          </div>
          <swan-tape-field label="Message" grows="lines" [text]="entry.body" (textChange)="store.editHistory(entry.id, { body: $event })" />
          <div class="pair">
            <swan-tape-field label="Minutes ago"><input class="minutes" type="number" min="1" [max]="mostMinutes" step="any" aria-label="Minutes ago" [value]="entry.minutesAgo" (change)="setMinutes(entry.id, entry.minutesAgo, $event)" /></swan-tape-field>
            <button swanButton look="plain" type="button" title="Remove" aria-label="Remove" (click)="store.removeHistory(entry.id)"><swan-icon name="trash" [size]="13" /></button>
          </div>
        </div>
      }
    </swan-tape-section>

    <swan-tape-section title="Tool steps" [emoji]="emoji.steps" [count]="form().toolSteps.length" [open]="store.stepsOpen()" (openChange)="store.stepsOpen.set($event)">
      <button buttons swanButton type="button" (click)="store.addStep()">Add</button>
      @for (step of form().toolSteps; track step.id) {
        <div class="entry" [attr.data-tape-row]="step.id">
          <div class="pair">
            <swan-tape-field label="Tool" [text]="step.name" (textChange)="store.editStep(step.id, { name: $event })" />
            <label><input type="checkbox" [checked]="step.isError ?? false" (change)="setFailed(step.id, $event)" />Failed</label>
            @if (form().toolSteps.length > 1) {
              <button swanButton look="plain" type="button" title="Remove" aria-label="Remove" (click)="store.removeStep(step.id)"><swan-icon name="trash" [size]="13" /></button>
            }
          </div>
          <swan-tape-field label="Input" grows="field" [text]="step.inputJson" (textChange)="store.editStep(step.id, { inputJson: $event })" />
          @if (problemOf(step.inputJson); as problem) { <p><swan-icon name="warning" [size]="12" />{{ problem }}</p> }
          <swan-tape-field label="Result" grows="lines" [most]="200" [text]="step.resultText" (textChange)="store.editStep(step.id, { resultText: $event })" />
          <div class="pair top">
            <swan-tape-field label="Thinking" grows="field" [text]="step.thinking ?? ''" (textChange)="store.editStep(step.id, { thinking: $event })" />
            <swan-tape-field label="Says" grows="field" [text]="step.assistantText ?? ''" (textChange)="store.editStep(step.id, { assistantText: $event })" />
          </div>
        </div>
      }
    </swan-tape-section>
  `,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
    .entry { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; padding: 6px; border-radius: 5px; background: var(--swan-ground); }
    .pair { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .top { align-items: flex-start; }
    .minutes { width: 60px; }
    label { display: flex; align-items: center; gap: 5px; flex: none; }
    p { display: flex; gap: 5px; padding-left: 78px; color: var(--swan-problem); }
  `,
})
export class TapeRowsComponent {
  readonly form = input.required<TapeForm>();
  protected readonly store = inject(TapeStore);
  protected readonly emoji = EMOJI;
  protected readonly problemOf = inputProblem;
  protected readonly mostMinutes = MOST_MINUTES;

  /** At least one. What is no number leaves it as it was. */
  protected setMinutes(id: string, before: number, event: Event): void {
    const field = event.target as HTMLInputElement, typed = field.valueAsNumber;
    const minutes = Number.isFinite(typed) ? Math.min(MOST_MINUTES, Math.max(1, typed)) : before;
    field.value = String(minutes);
    this.store.editHistory(id, { minutesAgo: minutes });
  }

  protected setFailed(id: string, event: Event): void { this.store.editStep(id, { isError: (event.target as HTMLInputElement).checked }); }
}
