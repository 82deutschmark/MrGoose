/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Says which texts the operator had typed were written over by something else, and brings them back, copies them or lets go of
 *          them. Under Write, and above the page beside Chat, where an answer can write over them too.
 * SRP/DRY check: Pass - ReplacedBar of ArenaWrite.swift. The texts are kept by tab-drafts.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { SwanTabId } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { copyTexts } from './arena-notices.component';
import { ArenaTabsStore } from './arena-tabs.store';
import { listed } from './tab-state';

@Component({
  selector: 'swan-replaced-bar',
  imports: [ButtonDirective, IconComponent],
  template: `
    @if (shown(); as now) {
      <div class="line">
        <span class="words">{{ now.texts.length === 1 ? 'A text you typed was replaced' : now.texts.length + ' texts you typed were replaced' }}: {{ now.names }}</span>
        <button swanButton type="button" [disabled]="!now.tab.texts.canBringBack()" (click)="now.tab.texts.bringBack()">Bring Mine Back</button>
        <button swanButton type="button" (click)="copy()">Copy</button>
        <button swanButton class="right" look="plain" type="button" aria-label="Let go of what you had typed" title="Let go of what you had typed" (click)="now.tab.texts.forgetReplaced()"><swan-icon name="cross" [size]="10" /></button>
      </div>
    }
  `,
  styles: `
    :host { display: block; flex: none; min-width: 0; }
    .line { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding: 5px 8px; }
    .words { display: -webkit-box; flex: 1 0 100%; min-width: 0; overflow: hidden; color: var(--swan-pending); overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
    .right { margin-left: auto; }
  `,
})
export class ReplacedBarComponent {
  readonly tab = input.required<SwanTabId>();
  private readonly tabs = inject(ArenaTabsStore);

  protected readonly shown = computed(() => {
    const tab = this.tabs.tabs().find(one => one.id === this.tab()), texts = tab?.texts.replacedHere() ?? [];
    return tab?.pageMatches() && texts.length ? { tab, texts, names: listed(texts.map(one => one.name)) } : null;
  });

  protected copy(): void { const now = this.shown(); if (now) void copyTexts(now.tab, now.texts); }
}
