/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What the Arena would refuse in the form on the page, while there is still time to change it, and asking the assistant to mend it.
 * SRP/DRY check: Pass - CheckBar in ChatView.swift. What is wrong comes from core/surfaces.ts.
 */
import { Component, inject, signal } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { ChatArenaStore } from './chat-arena.store';

@Component({
  selector: 'swan-check-bar',
  imports: [ButtonDirective, IconComponent],
  template: `
    @if (arena.problems(); as problems) {
      @if (!problems.length) { <div class="line good"><swan-icon name="check" [size]="13" /> Nothing the Arena would refuse</div> }
      @else {
        <div class="line">
          <button class="fold" type="button" [attr.aria-expanded]="isOpen()" (click)="isOpen.set(!isOpen())"><swan-icon [name]="isOpen() ? 'chevron-down' : 'chevron-right'" [size]="11" /> {{ problems.length === 1 ? '1 thing' : problems.length + ' things' }} to mend before you send</button>
          <button swanButton type="button" title="Sends this list to the assistant" [disabled]="!arena.canMend()" (click)="arena.mend()">Ask to Mend</button>
        </div>
        @if (isOpen()) { <ul tabindex="0" aria-label="Things to mend">@for (one of problems; track $index) { <li><b>{{ one.name }}</b> {{ one.text }}</li> }</ul> }
      }
    }
  `,
  styles: `
    :host { display: block; flex: none; padding: 6px 10px; border-bottom: 1px solid var(--swan-line); background: var(--swan-panel); }
    .line { display: flex; align-items: center; gap: 6px; }
    .good { color: var(--swan-broke); }
    .fold { display: inline-flex; align-items: center; gap: 6px; margin-right: auto; padding: 0; border: 0; background: none; color: var(--swan-pending); cursor: default; }
    ul { display: flex; flex-direction: column; gap: 4px; max-height: 110px; margin: 5px 0 0; padding: 0; overflow: auto; list-style: none; user-select: text; }
    li { overflow-wrap: anywhere; }
    b { font-weight: 500; }
  `,
})
export class CheckBarComponent {
  protected readonly arena = inject(ChatArenaStore);
  protected readonly isOpen = signal(true);
}
