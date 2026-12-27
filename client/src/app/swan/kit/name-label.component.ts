/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: An emoji and a name. The emoji has a fixed width, so names line up, and screen readers skip it.
 * SRP/DRY check: Pass - looks only. NameLabel in Kit.swift.
 */
import { Component, input } from '@angular/core';

@Component({
  selector: 'swan-name-label',
  template: `<span class="emoji" aria-hidden="true">{{ emoji() }}</span><span class="text">{{ text() }}</span>`,
  styles: `
    :host { display: inline-flex; align-items: center; gap: 4px; min-width: 0; max-width: 100%; }
    .emoji { flex: none; width: 18px; text-align: center; }
    .text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `,
})
export class NameLabelComponent {
  readonly emoji = input.required<string>();
  readonly text = input.required<string>();
}
