/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The column of markers with its edge, between the writing and the Arena page. Beside the page the edge can be dragged; without
 *          the page the writing takes the room. It is nothing at all while it is closed or no scenario is open.
 * SRP/DRY check: Pass - MarkerColumn in MarkerBoardView.swift. What is in it is marker-board.component.ts.
 */
import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { SWAN_ARENA } from '../desk/tokens';
import { PanelEdgeComponent } from '../kit/panel-edge.component';
import { MarkerBoardComponent } from './marker-board.component';
import { COLUMN, MarkerStore } from './marker.store';

/** Without the page. */
const MOST_ALONE = 320;

@Component({
  selector: 'swan-marker-column',
  imports: [MarkerBoardComponent, PanelEdgeComponent],
  host: { '[class.beside]': 'isBesidePage()', '[hidden]': '!isShown()' },
  template: `
    @if (isShown()) {
      <swan-marker-board [name]="tag()!.name" [screen]="screen()" [style.width.px]="width()" />
      @if (isBesidePage()) {
        <swan-panel-edge boxName="Width of the markers" [size]="width()" [least]="limits.least" [most]="limits.most" [usual]="limits.usual" (sizeChange)="store.width.set($event)" />
      }
    }
  `,
  styles: `
    :host { display: flex; flex: none; min-height: 0; border-left: 1px solid var(--swan-line); }
    :host([hidden]) { display: none; }
    /* In a small window it gives way, down to its least width. The line on its left is then the writing's own edge. */
    :host(.beside) { flex: 0 1 auto; min-width: 244px; border-left: 0; }
    swan-marker-board { flex: 0 1 auto; min-width: 240px; }
    swan-panel-edge { margin: 0 -3px; }
  `,
})
export class MarkerColumnComponent {
  readonly screen = input.required<'arena' | 'chat'>();
  protected readonly store = inject(MarkerStore);
  private readonly arena = inject(SWAN_ARENA);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly limits = COLUMN;

  protected readonly tag = computed(() => this.store.tagOn(this.screen()));
  protected readonly isShown = computed(() => this.store.open() && this.tag() !== null);
  private readonly pageIsHere = signal(false);
  protected readonly isBesidePage = computed(() => this.screen() === 'arena' ? this.arena.showsPage() : this.pageIsHere());
  protected readonly width = computed(() => {
    const width = Math.min(COLUMN.most, Math.max(COLUMN.least, this.store.width()));
    return this.isBesidePage() ? width : Math.min(width, MOST_ALONE);
  });

  constructor() {
    effect(() => {
      const tag = this.tag();
      // Another tab in front has other boxes, also when it is on the same scenario.
      this.arena.front();
      if (this.isShown()) untracked(() => this.store.show(tag));
    });
    // Chat puts the page beside itself only for some chats, so the column looks whether it is there.
    const look = () => this.pageIsHere.set(!!this.host.parentElement?.querySelector('swan-arena-page'));
    const changes = new MutationObserver(look);
    afterNextRender(() => {
      look();
      if (this.host.parentElement) changes.observe(this.host.parentElement, { childList: true });
    });
    inject(DestroyRef).onDestroy(() => changes.disconnect());
  }
}
