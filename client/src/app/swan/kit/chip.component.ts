/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A small label on grey. Lit: the one the next click works on. For an emoji and a name put a swan-name-label in it.
 * SRP/DRY check: Pass - looks only. Chip in Kit.swift.
 */
import { Component, input } from '@angular/core';

@Component({
  selector: 'swan-chip',
  host: { '[class.lit]': 'lit()', '[attr.title]': 'help() || null' },
  template: `<span><ng-content /></span>`,
  styles: `
    :host { display: inline-flex; align-items: center; min-width: 0; max-width: 100%; height: 20px; padding: 0 7px; border-radius: 5px; background: var(--swan-chip); font-size: 11px; }
    :host(.lit) { box-shadow: inset 0 0 0 1.5px var(--swan-lit); }
    span { display: inline-flex; align-items: center; min-width: 0; overflow: hidden; white-space: nowrap; }
  `,
})
export class ChipComponent {
  readonly lit = input(false);
  readonly help = input('');
}
