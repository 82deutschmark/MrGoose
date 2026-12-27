/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The raised key, put on a <button>: a flat face with a darker lower edge, on which it moves up and down. Its size
 *          never changes, so nothing around it moves. Clicks are the button's own. A screen sets the space inside the
 *          face with --swan-key-padding and the gap between its parts with `gap` on the button.
 * SRP/DRY check: Pass - looks only. KeyFace and KeyStyle in Kit.swift. A component, because the face is an element of its own.
 */
import { Component, input } from '@angular/core';

@Component({
  selector: 'button[swanKey]',
  host: { '[style.height.px]': 'height()', '[style.border-radius.px]': 'radius()', '[class.on]': 'isOn()', '[class.lit]': 'isLit()' },
  template: `<span class="face"><ng-content /></span>`,
  styles: `
    :host { position: relative; display: inline-block; flex: none; gap: 4px; min-width: 0; max-width: 100%; padding: 0 0 1px; border: 0; background: none; color: var(--swan-text); text-align: left; cursor: default; }
    :host::before { content: ""; position: absolute; inset: 2px 0 0; border-radius: inherit; background: var(--swan-key-edge); }
    .face { position: relative; display: flex; align-items: center; gap: inherit; height: 100%; min-width: 0; padding: var(--swan-key-padding, 0 7px); overflow: hidden; white-space: nowrap;
      border: 1px solid color-mix(in srgb, var(--swan-quiet) 40%, transparent); border-radius: inherit; background: var(--swan-key); }
    :host(:hover:not(:disabled)) .face { transform: translateY(-1px); border-color: color-mix(in srgb, var(--swan-quiet) 80%, transparent); background-color: var(--swan-key-over); }
    :host(:active:not(:disabled)) .face { transform: translateY(1px); }
    :host(.on) .face, :host(.on:hover:not(:disabled)) .face { border-color: var(--swan-accent); background-color: var(--swan-accent); color: var(--swan-on-accent); }
    :host(.lit) .face, :host(.lit:hover:not(:disabled)) .face { border-color: var(--swan-lit); box-shadow: inset 0 0 0 .5px var(--swan-lit); }
    :host(:disabled) { opacity: .45; }
  `,
})
export class KeyDirective {
  readonly height = input(24);
  readonly radius = input(5);
  /** In use: solid. */
  readonly isOn = input(false);
  /** The one the next click or Return works on: outlined. */
  readonly isLit = input(false);
}
