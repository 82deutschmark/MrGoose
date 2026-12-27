/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Every real token of the chosen family with its number, or those out of the operator's own model's file. Claude's are not
 *          public. Ported from TokenList in TagsView.swift.
 * SRP/DRY check: Pass - shows the list. Reading a file is the store's.
 */
import { Component, inject } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { TagsStore } from './tags.store';

@Component({
  selector: 'swan-token-list',
  imports: [ButtonDirective, EmptyPaneComponent],
  template: `
    @if (store.family(); as family) {
      <div class="head">
        <span class="from" [title]="'From ' + store.tokenSource()">From {{ store.tokenSource() }}</span>
        @if (store.hasOwnTokens()) { <button swanButton type="button" (click)="store.forgetTokens()">Use the Family's</button> }
        <button swanButton type="button" (click)="store.readTokens()">Read My Model's…</button>
      </div>
      <ul tabindex="0" aria-label="Real tokens">
        @for (token of family.tokens; track $index) {
          <li>
            <span class="token">{{ token.text }}</span>
            @if (!token.special) { <span class="plain">typing it works too</span> }
            <span class="number">{{ token.id }}</span>
          </li>
        }
      </ul>
      <p>“Typing it works too” means the tokenizer turns the plain characters into the real token whatever its settings.</p>
    } @else {
      <swan-empty-pane emoji="🔒" title="Not public" text="Anthropic does not publish Claude's own tokens." />
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; background: var(--swan-text-box); }
    .head { display: flex; flex: none; align-items: center; gap: 6px; padding: 5px 8px; }
    .from { flex: 1 1 0; min-width: 0; overflow: hidden; color: var(--swan-quiet); font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
    ul { flex: 1 1 0; min-height: 0; margin: 0; padding: 0; overflow: hidden auto; border: solid var(--swan-line); border-width: 1px 0; list-style: none; outline-offset: -2px; }
    li { display: flex; align-items: baseline; gap: 8px; padding: 4px 8px; }
    li + li { border-top: 1px solid var(--swan-line); }
    .token { flex: 1 1 0; min-width: 0; font: 12px/1.35 var(--swan-mono); font-variant-ligatures: none; overflow-wrap: anywhere; white-space: pre-wrap; user-select: text; }
    .plain { flex: none; color: var(--swan-pending); font-size: 11px; }
    .number { flex: none; color: var(--swan-quiet); font-variant-numeric: tabular-nums; user-select: text; }
    p { flex: none; padding: 6px 8px; color: var(--swan-quiet); font-size: 11px; }
  `,
})
export class TokenListComponent {
  protected readonly store = inject(TagsStore);
}
