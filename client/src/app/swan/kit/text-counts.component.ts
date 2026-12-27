/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The line under a text pane: characters, bytes and words. Characters are code points, as on the website, so
 *          invisible ones are counted too. Bytes are UTF-8. Words are what stands between white space.
 * SRP/DRY check: Pass - counting and showing the counts. TextCounts in Kit.swift.
 */
import { Component, computed, input } from '@angular/core';

/** "{n} characters   {n} bytes   {n} words", with three spaces between them and no singular forms, as on the Mac. */
export function countsOf(text: string): string {
  let characters = 0, bytes = 0;
  for (const character of text) {
    const code = character.codePointAt(0)!;
    characters += 1;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  const words = text.split(/\p{White_Space}+/u).filter(Boolean).length;
  return `${characters} characters   ${bytes} bytes   ${words} words`;
}

@Component({
  selector: 'swan-text-counts',
  template: `{{ counts() }}`,
  styles: `
    :host { display: block; flex: none; height: 22px; padding: 0 8px; overflow: hidden; color: var(--swan-quiet); font-size: 11px; line-height: 22px;
      font-variant-numeric: tabular-nums; text-overflow: ellipsis; white-space: pre; }
  `,
})
export class TextCountsComponent {
  readonly text = input.required<string>();
  protected readonly counts = computed(() => countsOf(this.text()));
}
