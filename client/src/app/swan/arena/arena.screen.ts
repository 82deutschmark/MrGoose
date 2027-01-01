/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Arena screen: the brief, Write or Attempts on the left, the markers when they are open, and the live page on the right. With
 *          the page hidden the left side has the room. Its shortcuts work while it is shown. Since 31-Dec-2026 the list of what is
 *          running (running-list.component.ts) lies over both halves while it is asked for.
 * SRP/DRY check: Pass - ArenaView of ArenaView.swift. Only the arrangement and the keys; every part is a component of its own.
 */
import { Component, DestroyRef, computed, inject } from '@angular/core';
import { SWAN_SHELL } from '../desk/tokens';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { PanelEdgeComponent } from '../kit/panel-edge.component';
import { MarkerColumnComponent } from '../markers/marker-column.component';
import { rowOf } from '../shell/key-rows';
import { ArenaAttemptsComponent } from './arena-attempts.component';
import { ArenaBriefComponent } from './arena-brief.component';
import { ArenaHeaderComponent } from './arena-header.component';
import { ArenaNoticesComponent } from './arena-notices.component';
import { ArenaPageComponent } from './arena-page.component';
import { ArenaShared } from './arena-shared';
import { ArenaTabRowComponent } from './arena-tab-row.component';
import { ArenaTabsStore } from './arena-tabs.store';
import { ArenaToolbarComponent } from './arena-toolbar.component';
import { ArenaWriteComponent } from './arena-write.component';
import { RunningListComponent } from './running-list.component';

const PANEL = { least: 280, most: 800, usual: 340 } as const;
/** The left side while no challenge is open: there is little to show, so the page gets the room. */
const SLIM = 220;

@Component({
  selector: 'swan-arena-screen',
  imports: [ArenaAttemptsComponent, ArenaBriefComponent, ArenaHeaderComponent, ArenaNoticesComponent, ArenaPageComponent, ArenaTabRowComponent, ArenaToolbarComponent, ArenaWriteComponent, EmptyPaneComponent, MarkerColumnComponent, PanelEdgeComponent, RunningListComponent],
  template: `
    <swan-arena-toolbar />
    <div class="under">
    <div class="halves" [attr.inert]="store.showsList() ? '' : null">
      <section class="panel" aria-label="Scenario" [class.wide]="!shared.showsPage()" [class.slim]="isSlim()" [style.width.px]="shared.showsPage() ? width() : null">
        @if (!shared.showsPage() && (shared.isApart || store.tabs().length > 1)) { <swan-arena-tab-row /> }
        <!-- Another tab has boxes with the same names. Made anew for each, they share no cursor and no Undo. -->
        @for (tab of [store.front()]; track tab.id) {
          @if (!isSlim()) { <swan-arena-header [tab]="tab" /> }
          <swan-arena-notices [tab]="tab.id" />
          <div class="view">
            @if (!tab.challenge()) {
              <swan-empty-pane emoji="🦢" title="Open a challenge on the page" text="Sign in there first if it asks. The challenge then shows up here." />
            } @else {
              @switch (tab.pane()) {
                @case ('brief') { <swan-arena-brief [tab]="tab.id" /> }
                @case ('write') { <swan-arena-write [tab]="tab" /> }
                @case ('attempts') { <swan-arena-attempts [tab]="tab.id" /> }
              }
            }
          </div>
        }
      </section>
      @if (shared.showsPage() && !isSlim()) {
        <swan-panel-edge boxName="Width of the panel" [size]="width()" [least]="panel.least" [most]="panel.most" [usual]="panel.usual" (sizeChange)="shared.panelWidth.set($event)" />
      }
      <swan-marker-column screen="arena" />
      @if (shared.showsPage()) { <swan-arena-page [tab]="store.front().id" /> }
    </div>
    <!-- The list lies over both halves. The page underneath stays in place and takes no clicks or keys meanwhile. -->
    @if (store.showsList()) { <swan-running-list /> }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; height: 100%; }
    .under { position: relative; display: flex; flex: 1; min-height: 0; }
    .halves { display: flex; flex: 1; min-width: 0; min-height: 0; overflow: auto hidden; }
    swan-running-list { position: absolute; inset: 0; z-index: 2; }
    .panel { display: flex; flex: 0 1 auto; flex-direction: column; min-width: 280px; min-height: 0; }
    .panel.wide { flex: 1 1 0; }
    .view { display: flex; flex: 1 1 0; flex-direction: column; min-height: 0; overflow: hidden; }
    .view > * { flex: 1 1 0; min-height: 0; }
    .panel.slim:not(.wide) { flex: none; min-width: 220px; border-right: 1px solid var(--swan-line); }
    .halves > swan-panel-edge { margin: 0 -3px; }
    swan-arena-page { flex: 1 1 0; min-width: 380px; }
    /* With the markers open as well, the page gives way first in a small window. */
    swan-marker-column:not([hidden]) + swan-arena-page { min-width: 200px; }
  `,
})
export class ArenaScreen {
  protected readonly store = inject(ArenaTabsStore);
  protected readonly shared = inject(ArenaShared);
  protected readonly panel = PANEL;
  protected readonly isSlim = computed(() => !this.store.front().challenge() && !this.store.front().slug());
  protected readonly width = computed(() => (this.isSlim() ? SLIM : this.shared.panelWidth()));

  constructor() {
    this.store.start();
    const { store } = this, destroyed = inject(DestroyRef);
    destroyed.onDestroy(store.watch());
    destroyed.onDestroy(inject(SWAN_SHELL).keys([
      rowOf('Ctrl+R', () => { if (!store.front().busy() && store.front().slug()) store.front().refresh(); }),
      rowOf('Ctrl+Shift+R', () => { if (!store.front().busy() && store.front().challenge()) void store.front().getResult(); }),
      rowOf('Ctrl+Alt+T', () => store.add()),
      rowOf('Ctrl+Alt+L', () => store.toggleList()),
      rowOf('Ctrl+Alt+W', () => void store.close(store.front())),
      rowOf('Ctrl+Shift+]', () => store.step(1)),
      rowOf('Ctrl+Shift+[', () => store.step(-1)),
    ]));
  }
}
