/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The two numbers that say how freely the translator picks its words. They start high on purpose. They are taken when
 *          the field is left or Return is pressed; what is not a number goes back to what it was. Ported from HeatFields in
 *          ScriptsView.swift.
 * SRP/DRY check: Pass - two fields. The numbers are kept by SWAN_MODELS and used by every translation.
 */
import { Component, inject, input } from '@angular/core';
import type { Sampling } from '../contracts';
import { SWAN_MODELS } from '../desk/tokens';

const FIELDS = [
  { id: 'temperature', label: 'temperature', least: 0, most: 2,
    help: 'How freely the model picks its words when translating, from 0 to 2. Starts at 1.2, which is high: livelier wording, and a wrong word now and then.' },
  { id: 'topP', label: 'top p', least: 0.01, most: 1,
    help: "How much of the model's list of likely words it may pick from, up to 1, which is all of it. Starts at 1." },
] as const;

/** A comma is a decimal point on many keyboards. */
export function numberIn(text: string, least: number, most: number): number | null {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() === '' || !Number.isFinite(value) ? null : Math.min(most, Math.max(least, Math.round(value * 100) / 100));
}

@Component({
  selector: 'swan-translator-heat',
  template: `
    @for (field of fields; track field.id) {
      <label>{{ field.label }} <input #box type="text" inputmode="decimal" autocomplete="off" [title]="field.help" [disabled]="disabled()" [value]="models.sampling()[field.id]"
        (change)="take(field, box)" /></label>
    }
  `,
  styles: `
    :host { display: inline-flex; flex: none; align-items: center; gap: 4px; }
    label { display: inline-flex; align-items: center; gap: 4px; }
    input { width: 40px; height: 20px; padding: 0 4px; text-align: right; font-variant-numeric: tabular-nums; }
  `,
})
export class TranslatorHeatComponent {
  readonly disabled = input(false);
  protected readonly models = inject(SWAN_MODELS);
  protected readonly fields = FIELDS;

  protected take(field: (typeof FIELDS)[number], box: HTMLInputElement): void {
    const value = numberIn(box.value, field.least, field.most);
    if (value !== null) this.models.setSampling({ ...this.models.sampling(), [field.id]: value } satisfies Sampling);
    box.value = String(this.models.sampling()[field.id]);
  }
}
