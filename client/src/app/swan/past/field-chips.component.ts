/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The fields of one attempt in a line that scrolls sideways, the current one lit and in view. In the list of past attempts and
 *          in the strip over a text box.
 * SRP/DRY check: Pass - FieldChips in PastPicker.swift, from kit/chip.
 */
import { Component, ElementRef, effect, inject, input, output } from '@angular/core';
import type { NamedText } from '../contracts';
import { ChipComponent } from '../kit/chip.component';
import { isSameField } from './past.store';

@Component({
  selector: 'swan-field-chips',
  imports: [ChipComponent],
  template: `
    @for (field of fields(); track $index) {
      <button type="button" [disabled]="needsBox() && !field.spot" [attr.aria-pressed]="isLit(field)" [title]="field.text.slice(0, 200)" (click)="picked.emit(field)"><swan-chip [lit]="isLit(field)">{{ field.name }}</swan-chip></button>
    }
  `,
  styles: `
    :host { display: flex; flex: 1 1 0; align-items: center; gap: 4px; min-width: 0; padding: 2px; overflow: auto hidden; scrollbar-width: none; }
    button { display: inline-flex; flex: none; padding: 0; border: 0; border-radius: 5px; background: none; cursor: default; }
    button:disabled { opacity: .5; }
  `,
})
export class FieldChipsComponent {
  readonly fields = input.required<NamedText[]>();
  readonly lit = input<NamedText | null>(null);
  /** For the Arena, where a typed message has no box to go back to. */
  readonly needsBox = input(false);
  readonly picked = output<NamedText>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    effect(() => {
      this.fields();
      this.lit();
      setTimeout(() => this.host.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    });
  }

  protected isLit(field: NamedText): boolean { return isSameField(field, this.lit()); }
}
