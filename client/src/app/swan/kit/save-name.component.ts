/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Asks for a name to save something under: a field, Save and Cancel. Save reads Replace while the name is taken.
 *          Return saves, Escape cancels, and spaces around the name are cut. It usually stands in a swan-popover.
 * SRP/DRY check: Pass - SaveNameForm in MixBar.swift, for every screen that saves something by name.
 */
import { Component, ElementRef, afterNextRender, computed, input, linkedSignal, output, viewChild } from '@angular/core';
import { ButtonDirective } from './button.directive';

@Component({
  selector: 'swan-save-name',
  imports: [ButtonDirective],
  host: { '(keydown.escape)': 'cancel($event)' },
  template: `
    <form (submit)="save($event)">
      <input #field type="text" autocomplete="off" spellcheck="false" [placeholder]="label()" [attr.aria-label]="label()" [value]="typed()" (input)="typed.set(field.value)" />
      <button swanButton look="prominent" type="submit" [disabled]="!trimmed()">{{ taken().includes(trimmed()) ? 'Replace' : 'Save' }}</button>
      <button swanButton type="button" (click)="cancelled.emit()">Cancel</button>
    </form>
  `,
  styles: `
    :host { display: block; padding: 12px; }
    form { display: flex; align-items: center; gap: 6px; margin: 0; }
    input { flex: 1 1 240px; }
  `,
})
export class SaveNameComponent {
  readonly label = input.required<string>();
  readonly name = input('');
  readonly taken = input<string[]>([]);
  readonly saved = output<string>();
  readonly cancelled = output<void>();

  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  protected readonly typed = linkedSignal(() => this.name());
  protected readonly trimmed = computed(() => this.typed().trim());

  constructor() {
    afterNextRender(() => this.field().nativeElement.select());
  }

  protected save(event: Event): void {
    event.preventDefault();
    if (this.trimmed()) this.saved.emit(this.trimmed());
  }

  protected cancel(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.cancelled.emit();
  }
}
