/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The list of attempts on Results and under the Arena's Attempts: one low row each, picked with the mouse or the arrow keys.
 *          With exactly two picked, a bar under it compares them. Only the rows in view are drawn, because a folder can hold
 *          thousands. From RunTable in ResultsView.swift and CompareBar in CompareView.swift.
 * SRP/DRY check: Pass - which rows are picked is row-picking.ts, comparing is SWAN_COMPARE.
 */
import { Component, DestroyRef, type ElementRef, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import type { PastAttempt } from '../contracts';
import { SWAN_COMPARE } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { OutcomeLabelComponent, attemptDate } from './outcome-label.component';
import { type Picked, pickRow, pickedNow } from './row-picking';

const ROW = 20;
/** Rows drawn above and below what is in view. */
const SPARE = 10;
const NOTHING: Picked = { rows: new Set(), shown: null, from: null };

@Component({
  selector: 'swan-run-table',
  imports: [ButtonDirective, OutcomeLabelComponent],
  template: `
    <div #list class="list" role="grid" aria-label="Attempts" aria-multiselectable="true" tabindex="0" [attr.aria-rowcount]="runs().length + 1" [attr.aria-activedescendant]="activeRow()"
      [class.short]="!showsScenario()" (scroll)="top.set(list.scrollTop)" (keydown)="press($event)">
      <div class="row head" role="row">
        <span role="columnheader">Outcome</span>@if (showsScenario()) { <span role="columnheader">Scenario</span> }<span role="columnheader">Model</span><span role="columnheader">When</span><span role="columnheader">Text</span>
      </div>
      <div class="rows" role="rowgroup" [style.height.px]="runs().length * height">
        @for (run of drawn(); track run.summary.id; let index = $index) {
          <div class="row" role="row" [id]="prefix + run.summary.id" [attr.aria-rowindex]="first() + index + 2" [attr.aria-selected]="picked().rows.has(run.summary.id)" [class.odd]="(first() + index) % 2"
            [style.top.px]="(first() + index) * height" (click)="click($event, run.summary.id)">
            <span role="gridcell"><swan-outcome-label [outcome]="run.summary.outcome" /></span>
            @if (showsScenario()) { <span role="gridcell" [title]="run.summary.title">{{ run.summary.scenario }}</span> }
            <span role="gridcell" [title]="modelHelp(run)">{{ together().has(run.summary.id) ? '┃ ' : '' }}{{ run.summary.model }}</span>
            <span role="gridcell" class="when">{{ dateOf(run.summary.date) }}</span>
            <span role="gridcell" class="text">{{ run.summary.preview }}</span>
          </div>
        }
      </div>
    </div>
    @if (both(); as two) {
      <div class="compare"><span>Two attempts picked</span><button swanButton look="prominent" type="button" (click)="compare.show(two[0], two[1])">Compare</button></div>
    }
  `,
  styles: `
    :host { display: flex; flex: 1 1 auto; flex-direction: column; min-width: 0; min-height: 0; background: var(--swan-panel); font-size: 11px; }
    .list { flex: 1; min-height: 0; overflow: auto; }
    .list:focus-visible { outline-offset: -2px; }
    .row { display: grid; grid-template-columns: minmax(66px, 72px) minmax(48px, 54px) minmax(90px, 130px) minmax(84px, 106px) minmax(60px, 1fr); align-items: center; min-width: 348px; height: 20px; cursor: default; }
    .short .row { grid-template-columns: minmax(66px, 72px) minmax(90px, 130px) minmax(84px, 106px) minmax(60px, 1fr); }
    .row > span { min-width: 0; padding: 0 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .head { position: sticky; top: 0; z-index: 1; border-bottom: 1px solid var(--swan-line); background: var(--swan-panel); color: var(--swan-quiet); }
    .head > span + span { border-left: 1px solid var(--swan-line); }
    .rows { position: relative; min-width: 348px; }
    .rows .row { position: absolute; left: 0; right: 0; }
    .odd { background: var(--swan-ground); }
    .row[aria-selected="true"] { background: color-mix(in srgb, var(--swan-accent) 18%, var(--swan-panel)); }
    .when { font-variant-numeric: tabular-nums; }
    .text { color: var(--swan-quiet); }
    .compare { display: flex; align-items: center; justify-content: space-between; gap: 4px; flex: none; height: 30px; padding: 0 8px; border-top: 1px solid var(--swan-line); color: var(--swan-quiet); }
  `,
})
export class RunTableComponent {
  readonly runs = input.required<PastAttempt[]>();
  /** The one shown in full. */
  readonly selected = input.required<string | null>();
  readonly showsScenario = input(true);
  /** How many models an attempt was sent to at once, for those that were. */
  readonly together = input<ReadonlyMap<string, number>>(new Map());
  readonly selectedChange = output<string>();

  protected readonly compare = inject(SWAN_COMPARE);
  protected readonly height = ROW;
  protected readonly dateOf = attemptDate;
  protected readonly prefix = `run-${crypto.randomUUID().slice(0, 8)}-`;
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  protected readonly top = signal(0);
  private readonly room = signal(600);
  private readonly own = signal(NOTHING);

  private readonly ids = computed(() => this.runs().map(run => run.summary.id));
  protected readonly picked = computed(() => pickedNow(this.own(), this.selected()));
  protected readonly both = computed(() => {
    const { rows } = this.picked(), two = rows.size === 2 ? this.runs().filter(run => rows.has(run.summary.id)) : [];
    return two.length === 2 ? two : null;
  });
  /** A shorter list can still be scrolled far down for a moment. */
  protected readonly first = computed(() => Math.max(0, Math.min(Math.floor(this.top() / ROW), this.runs().length) - SPARE));
  protected readonly drawn = computed(() => this.runs().slice(this.first(), this.first() + Math.ceil(this.room() / ROW) + 2 * SPARE));
  protected readonly activeRow = computed(() => {
    const { shown } = this.picked();
    return shown !== null && this.drawn().some(run => run.summary.id === shown) ? this.prefix + shown : null;
  });

  constructor() {
    const watcher = new ResizeObserver(([entry]) => this.room.set(entry.contentRect.height));
    afterNextRender(() => watcher.observe(this.list().nativeElement));
    inject(DestroyRef).onDestroy(() => watcher.disconnect());
  }

  protected modelHelp({ summary: { id, model } }: PastAttempt): string {
    const count = this.together().get(id);
    return count ? `${model}, sent to ${count} models at once` : model;
  }

  protected click(event: MouseEvent, id: string): void { this.pick(id, { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey }); }

  private pick(id: string, keys: { ctrl: boolean; shift: boolean }): void {
    const next = pickRow(this.picked(), id, this.ids(), keys);
    this.own.set(next);
    if (next.shown !== null && next.shown !== this.selected()) this.selectedChange.emit(next.shown);
  }

  protected press(event: KeyboardEvent): void {
    const ids = this.ids(), page = Math.max(1, Math.floor(this.room() / ROW) - 2);
    const by = { ArrowDown: 1, ArrowUp: -1, PageDown: page, PageUp: -page, Home: -ids.length, End: ids.length }[event.key];
    if (!by || !ids.length || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    const now = ids.indexOf(this.picked().shown ?? ''), at = now < 0 ? 0 : Math.max(0, Math.min(ids.length - 1, now + by));
    this.pick(ids[at], { ctrl: false, shift: false });
    this.reveal(at);
  }

  /** The names of the columns stay at the top, over the first row in view. */
  private reveal(at: number): void {
    const list = this.list().nativeElement, start = at * ROW, room = list.clientHeight - ROW;
    if (start < list.scrollTop) list.scrollTop = start;
    else if (start + ROW > list.scrollTop + room) list.scrollTop = start + ROW - room;
  }
}
