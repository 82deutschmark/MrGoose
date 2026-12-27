/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Arena's Attempts: what was read of this challenge so far, those sent together side by side, and one of them in full below.
 *          From AttemptsView in ArenaView.swift.
 * SRP/DRY check: Pass - the tab reads and holds the attempts, grouping is core/together.ts, the list and the detail are those of Results.
 */
import { Component, computed, inject, input, signal } from '@angular/core';
import type { SwanTabId } from '../contracts';
import { groupTogether } from '../core/together';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { kept } from '../kit/kept';
import { PanelEdgeComponent } from '../kit/panel-edge.component';
import { RunDetailComponent } from '../results/run-detail.component';
import { RunTableComponent } from '../results/run-table.component';
import { ArenaTabsStore } from './arena-tabs.store';

const USUAL_HEIGHT = 260;

@Component({
  selector: 'swan-arena-attempts',
  imports: [ButtonDirective, EmptyPaneComponent, PanelEdgeComponent, RunDetailComponent, RunTableComponent],
  template: `
    @if (shownTab(); as tab) {
      <section class="upper" aria-label="Attempts" [style.height.px]="height()">
        <div class="bar">
          <label><input type="checkbox" [checked]="onlyThis()" [disabled]="tab.busy()" (change)="onlyThis.set(!onlyThis())" /> Only this scenario</label>
          <span class="count">{{ shown().list.length }} of {{ tab.attempts().length }} read</span>
          <button swanButton type="button" title="Read the next 50 older attempts" [disabled]="tab.busy() || !tab.challenge() || !tab.hasMoreAttempts()" (click)="tab.readOlder()">Read 50 More</button>
        </div>
        @if (shown().list.length || tab.busy()) {
          <swan-run-table [runs]="shown().list" [together]="shown().together" [selected]="tab.attemptId()" (selectedChange)="tab.attemptId.set($event)" />
        } @else {
          <swan-empty-pane [emoji]="emoji.attempts" title="No attempts to show" text="They are read once when you open a challenge signed in. Get Result reads the newest again." />
        }
      </section>
      <swan-panel-edge side="bottom" boxName="Height of the list" [size]="height()" [least]="160" [most]="700" [usual]="usual" (sizeChange)="height.set($event)" />
      <swan-run-detail [summary]="picked()?.summary ?? null" [detail]="detail()" [challenge]="tab.slug()" />
    }
  `,
  styles: `
    :host { display: flex; flex: 1 1 auto; flex-direction: column; height: 100%; min-width: 0; min-height: 0; }
    .upper { display: flex; flex: 0 1 auto; flex-direction: column; min-height: 120px; }
    .bar { display: flex; align-items: center; flex: none; gap: 8px; padding: 8px; }
    label { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
    .count { flex: 0 1 auto; min-width: 0; margin-left: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--swan-quiet); font-variant-numeric: tabular-nums; }
    swan-run-detail { min-height: 120px; }
  `,
})
export class ArenaAttemptsComponent {
  readonly tab = input.required<SwanTabId>();

  private readonly tabs = inject(ArenaTabsStore);
  protected readonly emoji = EMOJI;
  protected readonly usual = USUAL_HEIGHT;
  protected readonly height = kept('arena.attemptsHeight', USUAL_HEIGHT);
  protected readonly onlyThis = signal(true);

  protected readonly shownTab = computed(() => this.tabs.tabs().find(tab => tab.id === this.tab()) ?? null);
  protected readonly shown = computed(() => {
    const tab = this.shownTab(), title = tab?.scenario()?.name;
    const wanted = (tab?.attempts() ?? []).filter(one => !this.onlyThis() || one.summary.title === title);
    const { list, together } = groupTogether(wanted.flatMap(one => {
      const detail = tab?.detailOf(one.summary.id);
      return detail ? [{ ...one, detail }] : [];
    }));
    return { list, together };
  });
  /** Also one that the box to tick keeps out of the list. */
  protected readonly picked = computed(() => this.shownTab()?.attempts().find(one => one.summary.id === this.shownTab()?.attemptId()) ?? null);
  protected readonly detail = computed(() => { const id = this.picked()?.summary.id; return id === undefined ? null : this.shownTab()?.detailOf(id) ?? null; });
}
