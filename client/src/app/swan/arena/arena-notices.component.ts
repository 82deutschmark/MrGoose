/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What an Arena tab has to say, one thing at a time and the most pressing first: a problem, a past attempt that is only partly
 *          back, or a note. Above that, and until it is dealt with, that a press on Send may have gone in, with the way to Attempts.
 *          It leads to the page itself when that asks something the picture does not answer. On the Arena screen and beside Chat.
 * SRP/DRY check: Pass - ArenaNotices and UnfinishedBar of ArenaView.swift. The sentences are the tab's.
 */
import { Component, computed, inject, input, output } from '@angular/core';
import type { NamedText, SwanTabId } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { copyText } from '../kit/copy';
import { IconComponent } from '../kit/icon.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import type { ArenaTab } from './arena-tab';
import { ArenaTabsStore } from './arena-tabs.store';
import type { KeptText } from './tab-drafts';

/** One text alone goes without its name. */
export async function copyTexts(tab: ArenaTab, texts: readonly (NamedText | KeptText)[], namesOne = false): Promise<void> {
  const all = texts.length === 1 && !namesOne ? texts[0].text : texts.map(({ name, text }) => `${name}:\n${text}`).join('\n\n');
  if (!await copyText(all)) tab.problem.set('Windows did not take the text. Another program may be holding the clipboard. Try again.');
}

@Component({
  selector: 'swan-arena-notices',
  imports: [ButtonDirective, IconComponent, ProblemBarComponent],
  template: `
    @if (shown(); as tab) {
      @if (tab.doubt(); as doubt) {
        <swan-problem-bar [text]="doubt" />
        <div class="ways">
          <button swanButton type="button" (click)="showAttempts(tab)">Show Attempts</button>
          <button swanButton class="last" look="plain" type="button" aria-label="Close" title="Close" (click)="tab.doubt.set(null)"><swan-icon name="cross" [size]="10" /></button>
        </div>
      }
      @if (tab.problem(); as problem) {
        <swan-problem-bar [text]="problem" />
        @if (tab.offersPage()) { <div class="ways"><button swanButton type="button" title="Shows this page in Chrome" (click)="tab.bringForward()">Bring Forward</button></div> }
      } @else if (tab.unfinished(); as unfinished) {
        <swan-problem-bar [text]="unfinished.reason" />
        <div class="ways">
          <button swanButton type="button" title="Carry on with what is left of this attempt" [disabled]="tab.busy()" (click)="tab.carryOn(unfinished)">Use Again</button>
          @if (unfinished.texts.length) { <button swanButton type="button" (click)="copy(tab, unfinished.texts)">Copy Missing Text</button> }
          <button swanButton class="last" look="plain" type="button" aria-label="Close" title="Close" (click)="tab.unfinished.set(null)"><swan-icon name="cross" [size]="10" /></button>
        </div>
      } @else if (tab.note(); as note) {
        <div class="note" role="status"><swan-icon name="info" [size]="13" /><span>{{ note }}</span></div>
      }
    }
  `,
  styles: `
    :host { display: block; flex: none; min-width: 0; max-height: 40%; overflow: auto; }
    .ways { display: flex; gap: 6px; padding: 0 8px 8px; }
    .last { margin-left: auto; }
    .note { display: flex; align-items: flex-start; gap: 6px; padding: 6px 8px; color: var(--swan-quiet); }
    .note swan-icon { margin-top: 1px; }
    .note span { min-width: 0; overflow-wrap: anywhere; user-select: text; }
  `,
})
export class ArenaNoticesComponent {
  readonly tab = input.required<SwanTabId>();
  /** Show Attempts was pressed. For a place that shows them in its own way. */
  readonly attempts = output<void>();
  private readonly tabs = inject(ArenaTabsStore);
  protected readonly shown = computed(() => this.tabs.tabs().find(tab => tab.id === this.tab()) ?? null);

  protected copy(tab: ArenaTab, texts: NamedText[]): void { void copyTexts(tab, texts, true); }
  protected showAttempts(tab: ArenaTab): void {
    tab.showPane('attempts');
    this.attempts.emit();
  }
}
