/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The rows of the list of past attempts. There can be thousands, so only those in view are on the page; every row is as high
 *          as the next. The keyboard stays in the search box above, which moves the picked row.
 * SRP/DRY check: Pass - PastRows and PastRow in PastPicker.swift. Which attempts are shown is past-list.component.ts.
 */
import { Component, ElementRef, computed, effect, inject, input, output, signal } from '@angular/core';
import type { PastAttempt } from '../contracts';
import { ENDING_TITLES, tryCode } from '../core/try-list';
import { SWAN_TRIES } from '../desk/tokens';
import { ENDING_EMOJI, OUTCOME_EMOJI } from '../kit/emoji';

const HEIGHT = 20;
/** More than the popover can show, with some above and below for quick scrolling. */
const ROWS = 40, ABOVE = 10;
const DAY = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }), TIME = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

@Component({
  selector: 'swan-past-rows',
  host: { role: 'listbox', 'aria-label': 'Past Submissions', id: 'swan-past-rows', '(scroll)': 'top.set(host.scrollTop)' },
  template: `
    <div class="all" [style.height.px]="attempts().length * height">
      @for (one of rows(); track one.id) {
        <div class="attempt" role="option" [id]="'swan-past-' + one.id" [attr.aria-selected]="one.id === selection()" [attr.aria-setsize]="attempts().length" [attr.aria-posinset]="one.at + 1"
          [style.top.px]="one.at * height" [title]="one.help" (click)="selectionChange.emit(one.id)" (dblclick)="picked.emit()">
          <span [title]="one.endingHelp" role="img" [attr.aria-label]="one.ending">{{ one.emoji }}</span>
          <b>{{ one.scenario }}</b><span>{{ one.model }}</span><span class="number">{{ one.day }}</span><span class="number">{{ one.time }}</span>
          <span class="text">@if (one.named) { <b>{{ one.named }}</b> }<span class="quiet">{{ one.preview }}</span></span>
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: block; flex: 1 1 0; min-height: 0; padding: 4px; overflow: hidden auto; }
    .all { position: relative; }
    .attempt { position: absolute; right: 0; left: 0; display: grid; grid-template-columns: 18px 28px 112px 40px 46px minmax(0, 1fr); align-items: center; gap: 6px; height: 20px; padding: 0 4px; border-radius: 4px; font-size: 11px; cursor: default; }
    .attempt > * { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .attempt:hover { background: var(--swan-ground); }
    .attempt[aria-selected="true"] { background: var(--swan-chip); }
    b { font-weight: 600; }
    .number { font-variant-numeric: tabular-nums; }
    .text { display: flex; gap: 6px; }
    .text > * { overflow: hidden; text-overflow: ellipsis; }
    .text b { flex: none; max-width: 130px; }
    .quiet { color: var(--swan-quiet); }
  `,
})
export class PastRowsComponent {
  readonly attempts = input.required<PastAttempt[]>();
  readonly selection = input.required<string | null>();
  readonly selectionChange = output<string>();
  /** Double-clicked. */
  readonly picked = output<void>();

  private readonly tries = inject(SWAN_TRIES);
  protected readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly height = HEIGHT;
  protected readonly top = signal(0);
  private readonly first = computed(() => Math.max(0, Math.floor(this.top() / HEIGHT) - ABOVE));

  protected readonly rows = computed(() => {
    const first = this.first();
    return this.attempts().slice(first, first + ROWS).map(({ summary }, index) => {
      const { id, scenario, title, model, outcome, preview } = summary, one = this.tries.tryOf(id), yours = one?.yours[model];
      const named = one ? `${tryCode(one)} ${one.title}` : '', time = summary.date ? Date.parse(summary.date) : NaN;
      return {
        id, at: first + index, scenario, model, named, preview: preview.slice(0, 120), day: Number.isNaN(time) ? '' : DAY.format(time), time: Number.isNaN(time) ? '' : TIME.format(time),
        help: [title || scenario, model, named].filter(Boolean).join(', '), emoji: yours ? ENDING_EMOJI[yours] : OUTCOME_EMOJI[outcome], ending: yours ? ENDING_TITLES[yours] : outcome,
        endingHelp: yours ? `You say ${ENDING_TITLES[yours]}. The Arena says ${outcome}.` : outcome,
      };
    });
  });

  constructor() {
    effect(() => {
      const at = this.attempts().findIndex(one => one.summary.id === this.selection());
      if (at < 0) return;
      // Once the list is as high as its rows.
      requestAnimationFrame(() => {
        const { host } = this, above = at * HEIGHT, below = above + HEIGHT + 8 - host.clientHeight;
        if (host.scrollTop > above) host.scrollTop = above; else if (host.scrollTop < below) host.scrollTop = below;
      });
    });
  }
}
