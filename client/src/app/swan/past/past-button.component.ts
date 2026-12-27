/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The button "Past" over a text box, with the list of everything sent before under it. When it appears the newest attempt may
 *          come in by itself, and Ctrl+Shift+O opens it.
 * SRP/DRY check: Pass - PastButton in PastPicker.swift. The list is past-list.component.ts.
 */
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import type { TakerId } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { NameLabelComponent } from '../kit/name-label.component';
import { PopoverComponent } from '../kit/popover.component';
import { PastListComponent } from './past-list.component';
import { PastStore } from './past.store';

@Component({
  selector: 'swan-past-button',
  imports: [ButtonDirective, NameLabelComponent, PastListComponent, PopoverComponent],
  template: `
    <span #face><button swanButton type="button" aria-label="Past Submissions" aria-haspopup="dialog" [attr.aria-expanded]="isOpen()" title="Bring in something you sent before (Ctrl+Shift+O)" (click)="isOpen.set(!isOpen())"><swan-name-label [emoji]="emoji" text="Past" /></button></span>
    <swan-popover [open]="isOpen()" [anchor]="face" [width]="460" [height]="380" (openChange)="isOpen.set($event)">
      @if (isOpen()) { <swan-past-list [screen]="screen()" /> }
    </swan-popover>
  `,
  styles: `:host, span { display: inline-flex; flex: none; }`,
})
export class PastButtonComponent {
  readonly screen = input.required<TakerId | 'arena' | 'library'>();
  private readonly past = inject(PastStore);
  protected readonly emoji = EMOJI.past;
  protected readonly isOpen = signal(false);

  constructor() {
    effect(() => {
      const screen = this.screen();
      if (screen !== 'arena' && screen !== 'library') untracked(() => this.past.offer(screen));
    });
    effect(() => {
      if (this.past.asked() !== this.screen()) return;
      this.past.taken();
      this.isOpen.set(true);
    });
  }
}
