/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A fenced text of an answer, exactly as written, with its way into the page: the button when the fence names a box, a list of
 *          boxes when it does not, and a check once the box holds just this text.
 * SRP/DRY check: Pass - FenceBlock in ChatTranscript.swift. Which box a name means is core/fillings.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { FillTarget } from '../contracts';
import type { FenceBlock } from '../core/markup';
import { SendMenuComponent } from '../desk/send-menu.component';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { ChatArenaStore } from './chat-arena.store';
import { CopyButtonComponent } from './copy-button.component';
import { PutMenuComponent } from './put-menu.component';

@Component({
  selector: 'swan-fence',
  imports: [ButtonDirective, CopyButtonComponent, IconComponent, PutMenuComponent, SendMenuComponent],
  template: `
    <div class="head">
      <span class="label" [title]="block().label">{{ block().label || 'Text' }}</span>
      @if (block().closed) {
        @if (isInPage()) { <span class="there"><swan-icon name="check" [size]="11" /> In the page</span> }
        @else if (target(); as to) {
          <button swanButton type="button" [disabled]="arena.isBusy()" [title]="'Fills ' + block().label + ' on the page, and adds its surface first if it is not there. Pressing Send there stays yours.'" (click)="arena.put([{ target: to, text: block().text }])">Put in Page</button>
        } @else if (arena.isOnScenario()) { <swan-put-menu [text]="block().text" /> }
        <swan-send-menu [text]="block().text" screen="chat" [origin]="origin()" />
        <swan-copy-button [text]="block().text" help="Copy exactly this text" />
      }
    </div>
    <pre>{{ block().text }}</pre>
  `,
  styles: `
    :host { display: block; min-width: 0; overflow: hidden; border: 1px solid var(--swan-line); border-radius: 5px; background: var(--swan-ground); }
    .head { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 4px 8px; min-height: 28px; padding: 3px 10px; border-bottom: 1px solid var(--swan-line); }
    .label { flex: 1 1 80px; min-width: 0; overflow: hidden; color: var(--swan-quiet); font-size: 11px; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
    .there { display: inline-flex; align-items: center; gap: 4px; color: var(--swan-broke); font-size: 11px; }
    pre { margin: 0; padding: 10px; font: 12.5px/1.45 var(--swan-mono); white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 4; user-select: text; }
  `,
})
export class FenceComponent {
  readonly block = input.required<FenceBlock>();
  readonly target = input.required<FillTarget | null>();
  protected readonly arena = inject(ChatArenaStore);
  private readonly box = computed(() => { const target = this.target(); return target && 'field' in target ? target.field : null; });
  protected readonly isInPage = computed(() => { const box = this.box(); return box !== null && this.arena.field(box)?.value === this.block().text; });
  protected readonly origin = computed(() => { const box = this.box(); return box === null ? null : this.arena.originOf(box); });
}
