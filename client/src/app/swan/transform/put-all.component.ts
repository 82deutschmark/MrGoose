/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: "Put Every Box Back" on the Transform screen: opens the list of the past submission's boxes. There only while one is in hand.
 * SRP/DRY check: Pass - PutAllButton in TransformPutAll.swift, the button. The list and running it are put-all-list.component.ts.
 */
import { Component, inject, signal } from '@angular/core';
import { SWAN_PAST } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { PopoverComponent } from '../kit/popover.component';
import { PutAllListComponent } from './put-all-list.component';

@Component({
  selector: 'swan-put-all',
  imports: [ButtonDirective, PopoverComponent, PutAllListComponent],
  template: `
    @if (past.inHand(); as inHand) {
      <span #button><button swanButton type="button" aria-haspopup="dialog" aria-label="Put Every Box Back" [attr.aria-expanded]="isOpen()"
        title="Run this chain on every field of the submission you tick, and put them all back under Write" (click)="isOpen.set(!isOpen())">
        <span class="long">Put Every Box Back</span><span class="short">Every Box</span>
      </button></span>
      <swan-popover [open]="isOpen()" [anchor]="button" [width]="400" (openChange)="isOpen.set($event)">
        @if (isOpen()) { <swan-put-all-list [past]="inHand" (done)="isOpen.set(false)" /> }
      </swan-popover>
    }
  `,
  styles: `
    :host { display: inline-flex; flex: none; }
    .short { display: none; }
    @container pane (width < 560px) { .long { display: none; } .short { display: inline; } }
  `,
})
export class PutAllComponent {
  protected readonly past = inject(SWAN_PAST);
  protected readonly isOpen = signal(false);
}
