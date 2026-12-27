/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Shows a text in columns read from top to bottom, read only: Chinese, Japanese, kana and Bopomofo with the first
 *          column at the right, Mongolian with the first at the left. Copy gives plain text. The screen puts the language on
 *          the element itself, <swan-columns-text lang="ja">, because it picks the letter forms.
 * SRP/DRY check: Pass - rows, in either direction, are exact-text.component.ts. ColumnsView.swift, without its web view.
 */
import { Component, input } from '@angular/core';

@Component({
  selector: 'swan-columns-text',
  host: { tabindex: '0', '[class.from-right]': 'firstAtRight()', '(copy)': 'copy($event)' },
  template: `<p>{{ text() }}</p>`,
  styles: `
    :host { display: block; flex: 1 1 auto; width: 100%; height: 100%; min-height: 0; padding: 8px; overflow: auto hidden; outline-offset: -2px; background: var(--swan-text-box);
      font: 18px/1.6 var(--swan-letters); writing-mode: vertical-lr; user-select: text; }
    :host(.from-right) { writing-mode: vertical-rl; }
    :host(:not(.from-right)) { font-family: "Noto Sans Mongolian", "Mongolian Baiti", var(--swan-letters); }
    p { white-space: pre-wrap; overflow-wrap: anywhere; }
  `,
})
export class ColumnsTextComponent {
  readonly text = input.required<string>();
  readonly firstAtRight = input(false);

  /** Without the fonts and colours a browser takes along. */
  protected copy(event: ClipboardEvent): void {
    const selected = getSelection()?.toString();
    if (!selected) return;
    event.preventDefault();
    event.clipboardData?.setData('text/plain', selected);
  }
}
