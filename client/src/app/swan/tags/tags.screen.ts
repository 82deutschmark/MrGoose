/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Tags screen, Ctrl+5: nested blocks on the left, the finished text on the right, with a line between them that can
 *          be moved. Both begin equally wide; where the line stood is not kept. An emoji here is only ever a label: one inside
 *          the output would become a token of its own. Ported from TagsView in TagsView.swift.
 * SRP/DRY check: Pass - the two panes and their widths. The left one is tag-blocks, the right one tags-output.
 */
import { Component, DestroyRef, ElementRef, computed, inject, signal } from '@angular/core';
import { PanelEdgeComponent } from '../kit/panel-edge.component';
import { TagBlocksComponent } from './tag-blocks.component';
import { TagsOutputComponent } from './tags-output.component';

const LEFT_LEAST = 400, RIGHT_LEAST = 380, EDGE = 7;

@Component({
  selector: 'swan-tags-screen',
  imports: [PanelEdgeComponent, TagBlocksComponent, TagsOutputComponent],
  template: `
    <swan-tag-blocks [style.width.px]="left()" />
    <swan-panel-edge boxName="Width of the blocks" [size]="left()" [least]="least" [most]="most()" [usual]="usual()" (sizeChange)="share.set($event / room())" />
    <swan-tags-output />
  `,
  styles: `
    :host { display: flex; height: 100%; min-width: 0; min-height: 0; background: var(--swan-ground); }
    swan-tag-blocks { flex: none; }
    swan-tags-output { flex: 1 1 0; }
  `,
})
export class TagsScreen {
  protected readonly least = LEFT_LEAST;
  /** What both panes have together. */
  protected readonly room = signal(LEFT_LEAST + RIGHT_LEAST);
  /** The left pane's part of it, so both grow with the window. */
  protected readonly share = signal(0.5);
  protected readonly most = computed(() => Math.max(LEFT_LEAST, this.room() - RIGHT_LEAST));
  protected readonly usual = computed(() => this.fitted(0.5));
  protected readonly left = computed(() => this.fitted(this.share()));

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const watcher = new ResizeObserver(() => { if (host.clientWidth) this.room.set(host.clientWidth - EDGE); });
    watcher.observe(host);
    inject(DestroyRef).onDestroy(() => watcher.disconnect());
  }

  private fitted(share: number): number { return Math.round(Math.min(this.most(), Math.max(LEFT_LEAST, this.room() * share))); }
}
