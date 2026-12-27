/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The right pane of Tags: the finished text with its real tokens in purple, or the list of the family's tokens, and how
 *          many of each there are. Ported from TagsOutput in TagsView.swift.
 * SRP/DRY check: Pass - shows what the store worked out. The bar is tags-output-bar, the token list token-list.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { TagsOutputBarComponent } from './tags-output-bar.component';
import { TagsStore } from './tags.store';
import { TokenListComponent } from './token-list.component';

@Component({
  selector: 'swan-tags-output',
  imports: [ProblemBarComponent, TagsOutputBarComponent, TokenListComponent],
  template: `
    <swan-tags-output-bar [(view)]="view" />
    <swan-problem-bar [text]="store.problem()" />
    @if (view() === 'tokens') {
      <swan-token-list />
    } @else {
      <div class="text" tabindex="0" role="region" aria-label="The finished text">@for (piece of store.output().pieces; track $index) {<span [class.token]="piece.token !== undefined">{{ piece.text }}</span>}</div>
    }
    <div class="foot">
      @if (!store.isClaude()) { <span class="tokens"><span class="dot" aria-hidden="true"></span>{{ store.output().tokenCount }} real tokens, in purple</span> }
      <span class="count">{{ characters() }} characters</span>
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
    swan-token-list { flex: 1 1 0; }
    .text { flex: 1 1 0; min-height: 0; padding: 10px; overflow: hidden auto; background: var(--swan-text-box); font: 12px/1.35 var(--swan-mono); font-variant-ligatures: none; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 4;
      user-select: text; outline-offset: -2px; }
    .token { background: color-mix(in srgb, var(--swan-token) 14%, transparent); color: var(--swan-token); }
    .foot { display: flex; flex: none; align-items: center; gap: 8px; height: 22px; padding: 0 8px; overflow: hidden; border-top: 1px solid var(--swan-line); font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .tokens { display: inline-flex; align-items: center; gap: 5px; color: var(--swan-token); }
    .dot { width: 9px; height: 9px; border-radius: 50%; background: currentColor; }
    .count { margin-left: auto; color: var(--swan-quiet); }
  `,
})
export class TagsOutputComponent {
  protected readonly store = inject(TagsStore);
  protected readonly view = signal<'text' | 'tokens'>('text');
  /** Code points, as everywhere in this layout. */
  protected readonly characters = computed(() => Array.from(this.store.output().text).length);
}
