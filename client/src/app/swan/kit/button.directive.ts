/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The ordinary button, put on a <button>: normal, prominent (white on the control colour) or plain (no frame, for
 *          a symbol). A button that shows only a symbol needs an aria-label and a title from the screen.
 * SRP/DRY check: Pass - looks only. The Mac's own small and large buttons.
 */
import { Component, input } from '@angular/core';

@Component({
  selector: 'button[swanButton]',
  host: { '[class.prominent]': "look() === 'prominent'", '[class.plain]': "look() === 'plain'", '[class.large]': "size() === 'large'" },
  template: `<ng-content />`,
  styles: `
    :host { display: inline-flex; align-items: center; justify-content: center; gap: 4px; flex: none; height: 20px; padding: 0 8px; border: 1px solid var(--swan-key-edge); border-radius: 5px;
      background: var(--swan-key); color: var(--swan-text); font: 12px/1 var(--swan-sans); white-space: nowrap; cursor: default; }
    :host(.large) { height: 26px; padding: 0 12px; border-radius: 6px; font-size: 13px; }
    :host(:hover:not(:disabled)) { border-color: var(--swan-quiet); background: var(--swan-key-over); }
    :host(:active:not(:disabled)) { background: var(--swan-chip); }
    :host(.prominent) { border-color: var(--swan-control); background: var(--swan-control); color: var(--swan-on-accent); }
    :host(.prominent:hover:not(:disabled)) { border-color: var(--swan-control); background: color-mix(in srgb, var(--swan-control) 88%, var(--swan-text)); }
    :host(.prominent:active:not(:disabled)) { background: color-mix(in srgb, var(--swan-control) 74%, var(--swan-text)); }
    :host(.plain) { padding: 0 3px; border-color: transparent; background: none; }
    :host(.plain:hover:not(:disabled)) { border-color: transparent; background: var(--swan-chip); }
    :host(:disabled) { opacity: .45; }
  `,
})
export class ButtonDirective {
  readonly look = input<'normal' | 'prominent' | 'plain'>('normal');
  readonly size = input<'small' | 'large'>('small');
}
