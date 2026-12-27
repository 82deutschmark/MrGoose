/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A label of one fixed width and what belongs to it, so the fields line up down every card of Tape's form. With `text` it is a
 *          text field: one line, or one that grows. With `grows` "field" Return goes to the next field and Alt+Return begins a line,
 *          with "lines" Return begins one. Without `text` the slot is shown.
 * SRP/DRY check: Pass - TapeLabelled and TapeField in TapeView.swift. The growing box is the kit's.
 */
import { Component, input, output } from '@angular/core';
import { GrowingTextComponent } from '../kit/growing-text.component';

/** One line of the small letters, with the box's own space around it. */
const ONE_LINE = 22;

@Component({
  selector: 'swan-tape-field',
  imports: [GrowingTextComponent],
  host: { '[attr.title]': 'help() || null' },
  template: `
    <span class="label" aria-hidden="true">{{ label() }}</span>
    <div class="value">
      @if (text() === undefined) { <ng-content /> }
      @else if (grows() === 'no') {
        <input type="text" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" [attr.aria-label]="label()" [placeholder]="placeholder()" [value]="text()" (input)="typed($event)" />
      } @else {
        <swan-growing-text [text]="text() ?? ''" [boxName]="label()" [least]="oneLine" [most]="most()" [singleLine]="grows() === 'field'" (textChange)="textChange.emit($event)" />
      }
    </div>
  `,
  styles: `
    :host { display: flex; align-items: baseline; gap: 6px; flex: 1; min-width: 0; }
    .label { flex: none; width: 72px; overflow: hidden; color: var(--swan-quiet); text-overflow: ellipsis; white-space: nowrap; }
    .value { flex: 1; min-width: 0; }
    input { width: 100%; }
    :host:has(swan-growing-text) { align-items: flex-start; }
    :host:has(swan-growing-text) .label { line-height: 22px; }
  `,
})
export class TapeFieldComponent {
  readonly label = input.required<string>();
  readonly text = input<string>();
  readonly grows = input<'no' | 'field' | 'lines'>('no');
  readonly most = input(160);
  readonly placeholder = input('');
  readonly help = input('');
  readonly textChange = output<string>();
  protected readonly oneLine = ONE_LINE;

  protected typed(event: Event): void { this.textChange.emit((event.target as HTMLInputElement).value); }
}
