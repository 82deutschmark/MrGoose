/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One name or marker on the Dossier screen: a click copies it exactly, and a right-click sends it to another screen.
 * SRP/DRY check: Pass - CopyKey in DossierView.swift, from the key, the copy helper and the menu of kit/.
 */
import { Component, inject, input, signal } from '@angular/core';
import type { MenuEntry, TakerId } from '../contracts';
import { TAKER_IDS, screenRow } from '../desk/screens';
import { SWAN_DESK, SWAN_DIALOGS } from '../desk/tokens';
import { copyText } from '../kit/copy';
import { KeyDirective } from '../kit/key.directive';

@Component({
  selector: 'swan-copy-key',
  imports: [KeyDirective],
  template: `
    <button swanKey type="button" [height]="22" [title]="refused() ? 'Windows refused the clipboard. Try again.' : 'Copy ' + text()" (click)="copy()" (contextmenu)="sendTo($event)">
      <span class="text">{{ text() }}</span>@if (count() > 1) { <span class="count">{{ count() }}</span> }
    </button>
  `,
  styles: `
    :host { display: inline-flex; min-width: 0; max-width: 100%; font-size: 11px; }
    .text { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    .count { flex: none; color: var(--swan-quiet); font-variant-numeric: tabular-nums; }
  `,
})
export class CopyKeyComponent {
  readonly text = input.required<string>();
  readonly count = input(1);
  private readonly desk = inject(SWAN_DESK);
  private readonly dialogs = inject(SWAN_DIALOGS);
  protected readonly refused = signal(false);

  protected async copy(): Promise<void> { this.refused.set(!await copyText(this.text())); }

  protected async sendTo(event: MouseEvent): Promise<void> {
    event.preventDefault();
    const entries: MenuEntry[] = TAKER_IDS.map(id => ({ kind: 'item', id, label: `Send to ${screenRow(id).emoji} ${screenRow(id).name}` }));
    const picked = await this.dialogs.menuAt({ x: event.clientX, y: event.clientY }, entries);
    if (picked) this.desk.send(this.text(), picked as TakerId, null);
  }
}
