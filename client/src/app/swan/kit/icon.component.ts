/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The symbols on Swan's buttons, drawn as line icons in place of the Mac's SF Symbols. Hidden from screen readers:
 *          the button around one carries the name.
 * SRP/DRY check: Pass - the only place with icon paths in this layout.
 */
import { Component, computed, input } from '@angular/core';
import type { IconName } from '../contracts';

/** In a box of 24. `filled`: a shape with a mark cut out of it in place of lines. */
const PATHS: Record<IconName, string> = {
  'arrow-left': 'M19 12H5M11 6l-6 6 6 6',
  'arrow-right': 'M5 12h14M13 6l6 6-6 6',
  copy: 'M9 9h11v12H9zM15 9V4H4v12h5',
  check: 'M4 12.5l5.5 5.5L20 6.5',
  cross: 'M5 5l14 14M19 5L5 19',
  'chevron-right': 'M8 4l8 8-8 8',
  'chevron-down': 'M4 8l8 8 8-8',
  warning: 'M12 2.5L23 21.5H1zM11 9v6h2V9zM11 16.7v2h2v-2z',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7v.6',
  sliders: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  link: 'M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L12 5.6M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2',
  shuffle: 'M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3',
  die: 'M4 4h16v16H4zM8.5 8.5v.01M15.5 8.5v.01M12 12v.01M8.5 15.5v.01M15.5 15.5v.01',
  plus: 'M12 4v16M4 12h16',
  minus: 'M4 12h16',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21',
  refresh: 'M20 11a8 8 0 0 0-14-4.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.5l2-2.5M20 20v-5h-5',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6',
  folder: 'M3 6h6l2 2h10v11H3z',
  eye: 'M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  'eye-off': 'M4 4l16 16M9.5 5.8A10 10 0 0 1 12 5.5c6.500 0 10 6.500 10 6.500a17 17 0 0 1-3.200 3.900M6 7.700A16 16 0 0 0 2 12s3.500 6.500 10 6.500a10 10 0 0 0 4-.8M10 10a3 3 0 0 0 4 4',
  stop: 'M6 6h12v12H6z',
  play: 'M7 4l13 8-13 8z',
  pin: 'M9 3h6M10 3v6l-4 5h12l-4-5V3M12 14v7',
  more: 'M5 12v.01M12 12v.01M19 12v.01',
  external: 'M13 4h7v7M20 4l-9 9M17 14v6H4V7h6',
  picture: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.500 8.500v.01',
  save: 'M12 3v12M7 10l5 5 5-5M4 16v5h16v-5',
  undo: 'M9 5L4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 5l5 5-5 5M20 10H10a6 6 0 0 0 0 12h3',
  offline: 'M3 3l18 18M5 12.500a10 10 0 0 1 4-2.300M2 9a15 15 0 0 1 4-2.600M12 6a14 14 0 0 1 10 3M15.500 11a10 10 0 0 1 3.500 1.500M8.500 16a5 5 0 0 1 7 0M12 20v.01',
};
const FILLED = new Set<IconName>(['warning', 'stop', 'play']);
/** Drawn with dots, which need a wider pen. */
const DOTTED = new Set<IconName>(['more', 'die']);

@Component({
  selector: 'swan-icon',
  template: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" [class.filled]="filled()" [class.dotted]="dotted()"
    [attr.width]="size()" [attr.height]="size()"><path [attr.d]="path()" /></svg>`,
  styles: `
    :host { display: inline-flex; flex: none; vertical-align: middle; }
    svg { display: block; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    .filled { fill: currentColor; fill-rule: evenodd; stroke: none; }
    .dotted { stroke-width: 2.6; }
  `,
})
export class IconComponent {
  readonly name = input.required<IconName>();
  readonly size = input(14);
  protected readonly path = computed(() => PATHS[this.name()]);
  protected readonly filled = computed(() => FILLED.has(this.name()));
  protected readonly dotted = computed(() => DOTTED.has(this.name()));
}
