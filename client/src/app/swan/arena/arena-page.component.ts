/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Arena page with its row of tabs, on the Arena screen and beside a chat: the picture, the way to bring the real page
 *          forward in Chrome, and what to do when the page did not load.
 * SRP/DRY check: Pass - PagePane of ArenaView.swift. The picture is page-picture.component.ts, the tabs arena-tab-row.component.ts.
 */
import { Component, DestroyRef, computed, inject, input, viewChild } from '@angular/core';
import type { SwanTabId } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { ArenaTabRowComponent } from './arena-tab-row.component';
import { ArenaTabsStore } from './arena-tabs.store';
import { PagePictureComponent } from './page-picture.component';

@Component({
  selector: 'swan-arena-page',
  imports: [ArenaTabRowComponent, ButtonDirective, IconComponent, PagePictureComponent],
  template: `
    <swan-arena-tab-row>
      <button swanButton look="plain" type="button" aria-label="New picture of the page" title="Start the picture of the page anew" [disabled]="!shown().page()" (click)="picture().again()"><swan-icon name="refresh" [size]="12" /></button>
      <button swanButton look="plain" type="button" title="Bring the real page forward in Chrome" [disabled]="!shown().page()" (click)="shown().bringForward()"><swan-icon name="external" [size]="12" />Bring Forward</button>
    </swan-arena-tab-row>
    <div class="pane">
      <swan-page-picture [tab]="shown()" />
      @if (shown().pageProblem(); as problem) {
        <div class="failed" role="alert"><swan-icon name="offline" [size]="26" /><h2>The Arena did not load</h2><p>{{ problem }}</p><button swanButton type="button" [disabled]="shown().busy()" (click)="shown().tryAgain()">Try Again</button></div>
      }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
    .pane { position: relative; flex: 1; min-height: 0; }
    swan-page-picture { height: 100%; }
    .failed { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 24px; overflow: auto; background: var(--swan-panel); }
    .failed p { max-width: 70ch; color: var(--swan-quiet); white-space: pre-line; user-select: text; }
  `,
})
export class ArenaPageComponent {
  readonly tab = input.required<SwanTabId>();
  private readonly store = inject(ArenaTabsStore);
  protected readonly picture = viewChild.required(PagePictureComponent);
  protected readonly shown = computed(() => this.store.find(this.tab()));

  constructor() {
    this.store.start();
    inject(DestroyRef).onDestroy(this.store.watch());
  }
}
