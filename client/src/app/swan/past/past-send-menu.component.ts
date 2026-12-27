/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The menu "Send To" of one attempt: back into its boxes under Write, to any screen that takes a text, or into the Library.
 *          It moves texts inside the app only.
 * SRP/DRY check: Pass - PastSendMenu in PastPicker.swift. The menu of a plain text is desk/send-menu.component.ts.
 */
import { Component, inject, input } from '@angular/core';
import type { MenuEntry, NamedText, PastAttempt, TakerId } from '../contracts';
import { TAKER_IDS, screenRow } from '../desk/screens';
import { MenuComponent } from '../kit/menu.component';
import { PastStore } from './past.store';

@Component({
  selector: 'swan-past-send-menu',
  imports: [MenuComponent],
  template: `<swan-menu [entries]="entries" help="Use Again puts every text back in its box under Write. The others work on its longest text or the whole attempt." (picked)="send($event)">Send To</swan-menu>`,
  styles: `:host { display: inline-flex; flex: none; }`,
})
export class PastSendMenuComponent {
  readonly attempt = input.required<PastAttempt>();
  /** Left out: its longest text. */
  readonly field = input<NamedText>();
  private readonly past = inject(PastStore);

  protected readonly entries: MenuEntry[] = [
    { kind: 'item', id: 'arena', label: `${screenRow('arena').emoji} Use Again` }, { kind: 'divider' },
    ...TAKER_IDS.map((id): MenuEntry => ({ kind: 'item', id, label: `${screenRow(id).emoji} ${screenRow(id).name}` })), { kind: 'divider' },
    { kind: 'item', id: 'library', label: `${screenRow('library').emoji} Save to Library` },
  ];

  protected send(id: string): void {
    if (id === 'library') void this.past.keep(this.attempt());
    else void this.past.bring(this.attempt(), id as TakerId | 'arena', this.field());
  }
}
