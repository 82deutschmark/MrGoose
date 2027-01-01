/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The assistants' small bolt in a ring: beside the name of an assistant's group in the list of what is running, and filled
 *          in a row while an assistant is at work in that tab. Hidden from screen readers, because the words beside it say it.
 * SRP/DRY check: Pass - looks only; stands for the Mac's bolt.horizontal.circle. kit/icon.component.ts has no bolt, and the kit is
 *          not this folder's to add to.
 */
import { Component, input } from '@angular/core';

@Component({
  selector: 'swan-running-bolt',
  host: { 'aria-hidden': 'true', '[class.filled]': 'filled()' },
  template: `<svg viewBox="0 0 12 12" focusable="false"><circle cx="6" cy="6" r="5.2" /><path d="M7.1 2.5L3.7 6.7h2.1L4.9 9.5l3.4-4.2H6.2z" /></svg>`,
  styles: `
    :host { display: inline-flex; flex: none; color: var(--swan-quiet); }
    :host(.filled) { color: var(--swan-accent); }
    svg { display: block; width: 12px; height: 12px; }
    circle { fill: none; stroke: currentColor; stroke-width: 1.1; }
    path { fill: currentColor; }
    :host(.filled) circle { fill: currentColor; }
    :host(.filled) path { fill: var(--swan-panel); }
  `,
})
export class RunningBoltComponent {
  /** True while somebody is at work there. */
  readonly filled = input(false);
}
