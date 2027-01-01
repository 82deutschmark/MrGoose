/*
 * Author: Claude Opus 5.6; the warning sign of a run that is over and not submitted by Claude Mythos 5.2 (31-Dec-2026)
 * Date: 31-Dec-2026
 * PURPOSE: How an Arena tab is doing, in one small sign. Hidden from screen readers, because the tab says it in words. A chat that
 *          goes on has no sign of its own: its mark shows the newest judging, and the words say that it can go on.
 * SRP/DRY check: Pass - TabMark of ArenaTabRow.swift. Which state it is comes from tab-state.ts.
 */
import { Component, input } from '@angular/core';
import { OUTCOME_EMOJI } from '../kit/emoji';
import type { TabState } from './tab-state';

@Component({
  selector: 'swan-tab-mark',
  host: { 'aria-hidden': 'true' },
  template: `
    @switch (state()) {
      @case ('empty') { <svg viewBox="0 0 12 12" class="empty"><circle cx="6" cy="6" r="4" stroke-dasharray="2 1.6" /></svg> }
      @case ('filled') { <svg viewBox="0 0 12 12" class="filled"><circle cx="6" cy="6" r="4.5" /></svg> }
      @case ('changed') { <svg viewBox="0 0 12 12" class="pending"><path d="M2 10l.6-2.5L8.5 1.600l1.900 1.900-5.900 5.900z" /></svg> }
      @case ('running') { <svg viewBox="0 0 12 12" class="turning"><path d="M6 1.5a4.5 4.5 0 1 1-4.5 4.5" /></svg> }
      @case ('unjudged') { <svg viewBox="0 0 12 12" class="warning"><path d="M6 1.600L10.900 10.300H1.100z" /><path class="cut" d="M6 4.700v2.800M6 9.100v.1" /></svg> }
      @case ('finished') { <svg viewBox="0 0 12 12" class="pending"><path d="M1.5 7l1.600-4.5h5.800L10.5 7v3h-9zM1.5 7h2.700l.7 1.300h2.200L7.800 7h2.700" /></svg> }
      @case ('broke') { {{ ends.Break }} }
      @case ('held') { {{ ends.Held }} }
    }
  `,
  styles: `
    :host { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 14px; font-size: 10px; }
    svg { width: 11px; height: 11px; fill: none; stroke: var(--swan-quiet); stroke-width: 1.3; stroke-linejoin: round; }
    .filled { fill: var(--swan-accent); stroke: none; }
    .pending { stroke: var(--swan-pending); }
    .warning { fill: var(--swan-pending); stroke: var(--swan-pending); }
    .warning .cut { fill: none; stroke: var(--swan-panel); stroke-width: 1.2; stroke-linecap: round; }
    .turning { stroke: var(--swan-accent); animation: turn .9s linear infinite; }
    @keyframes turn { to { transform: rotate(1turn); } }
    @media (prefers-reduced-motion: reduce) { .turning { animation-duration: 4s; } }
  `,
})
export class TabMarkComponent {
  readonly state = input.required<TabState>();
  protected readonly ends = OUTCOME_EMOJI;
}
