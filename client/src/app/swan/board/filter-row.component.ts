/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The line between the texts and the board on Transform and Mix: the filter box, a readout that says what a click will do
 *          and what the name under the pointer does, the setting of the step or look at hand, and the screen's menu (slot).
 * SRP/DRY check: Pass - FilterRow of TransformView.swift and MixFilterRow of MixView.swift, which differ only in their words.
 */
import { Component, ElementRef, computed, input, output, viewChild } from '@angular/core';
import type { Transform } from '../contracts';

export interface Readout {
  /** What a click does, in the colour of what is lit. */
  click: string;
  /** What a Shift-click does, or "". */
  shift: string;
  about: string;
}
export interface ShownSetting {
  /** Another one gets a box of its own, so typing for one never ends up in another. */
  key: string;
  label: string;
  param: NonNullable<Transform['param']>;
  value: string;
}

@Component({
  selector: 'swan-filter-row',
  template: `
    <input #filter class="find" type="text" spellcheck="false" autocomplete="off" placeholder="Find a transform" aria-label="Find a transform"
      title="Return picks the outlined name, Escape clears (Ctrl+L)" [value]="query()" (input)="queryChange.emit(filter.value)"
      (keydown.enter)="picked.emit(false)" (keydown.shift.enter)="picked.emit(true)" (keydown.escape)="queryChange.emit('')" />
    <p class="readout" [title]="whole()"><b>{{ readout().click }}</b>{{ rest() }}</p>
    @for (one of settings(); track one.key) {
      <label class="setting" [title]="one.param.hint"><span>{{ one.label }}</span>
        <input #typed type="text" spellcheck="false" autocomplete="off" [placeholder]="one.param.default" [value]="one.value" (input)="settingChange.emit(typed.value)" (blur)="settingDone.emit()" /></label>
    }
    <ng-content />
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 10px; height: 26px; min-width: 0; }
    .find { flex: none; width: 170px; }
    .readout { flex: 1; min-width: 0; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: pre; color: var(--swan-quiet); font-size: 11px; }
    b { color: var(--swan-lit); font-weight: 600; }
    .setting { display: flex; flex: none; align-items: center; gap: 6px; color: var(--swan-quiet); white-space: nowrap; }
    .setting input { width: 130px; color: var(--swan-text); }
  `,
})
export class FilterRowComponent {
  readonly query = input.required<string>();
  readonly readout = input.required<Readout>();
  readonly setting = input<ShownSetting | null>(null);
  readonly queryChange = output<string>();
  /** Return in the filter box; true with Shift. */
  readonly picked = output<boolean>();
  readonly settingChange = output<string>();
  readonly settingDone = output<void>();

  private readonly filter = viewChild.required<ElementRef<HTMLInputElement>>('filter');
  protected readonly settings = computed(() => { const setting = this.setting(); return setting ? [setting] : []; });
  protected readonly rest = computed(() => { const { shift, about } = this.readout(); return `${shift ? `   ${shift}` : ''}${about ? `   ${about}` : ''}`; });
  /** The line is cut short in a small window. */
  protected readonly whole = computed(() => { const { click, shift, about } = this.readout(); return [click, shift, about].filter(Boolean).join('\n'); });

  focus(): void { this.filter().nativeElement.select(); }
}
