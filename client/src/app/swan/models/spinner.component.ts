/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The small turning ring that says something is on its way, for the screens of this group and the Compare window.
 * SRP/DRY check: Pass - looks only, no store. kit/ has none; it would fit there.
 */
import { Component, input } from '@angular/core';

@Component({
  selector: 'swan-spinner',
  host: { role: 'status', '[attr.aria-label]': 'label()', '[style.width.px]': 'size()', '[style.height.px]': 'size()' },
  template: '',
  styles: `
    :host { display: inline-block; flex: none; border: 2px solid var(--swan-line); border-top-color: var(--swan-control); border-radius: 50%; vertical-align: middle; animation: turn .9s linear infinite; }
    @keyframes turn { to { transform: rotate(1turn); } }
    @media (prefers-reduced-motion: reduce) { :host { animation-duration: 4s; } }
  `,
})
export class SpinnerComponent {
  readonly size = input(13);
  readonly label = input('Working');
}
