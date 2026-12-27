/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Says over every screen why a text could not go back into the Arena, and keeps the text within reach.
 * SRP/DRY check: Pass - StuckBar in Desk.swift. The reason and the text are the Desk's.
 */
import { Component, inject, linkedSignal } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { copyText } from '../kit/copy';
import { IconComponent } from '../kit/icon.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { SWAN_DESK } from './tokens';

@Component({
  selector: 'swan-stuck-bar',
  imports: [ButtonDirective, IconComponent, ProblemBarComponent],
  template: `
    @if (desk.stuck(); as stuck) {
      <div>
        <swan-problem-bar [text]="stuck.reason" />
        @if (refused()) { <span class="refused">Windows refused the clipboard. Try again.</span> }
        <button swanButton type="button" (click)="copy(stuck.text)">Copy Text</button>
        <button swanButton look="plain" type="button" aria-label="Close" title="Close" (click)="desk.forgetStuck()"><swan-icon name="cross" [size]="11" /></button>
      </div>
    }
  `,
  styles: `
    :host { display: block; flex: none; }
    div { display: flex; align-items: center; gap: 8px; padding-right: 8px; border-bottom: 1px solid var(--swan-line); background: var(--swan-panel); }
    swan-problem-bar { flex: 1; }
    .refused { color: var(--swan-problem); }
  `,
})
export class StuckBarComponent {
  protected readonly desk = inject(SWAN_DESK);
  /** About this text only; another one begins afresh. */
  protected readonly refused = linkedSignal({ source: this.desk.stuck, computation: () => false });

  protected async copy(text: string): Promise<void> { this.refused.set(!await copyText(text)); }
}
