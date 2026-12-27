/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The menu at the top of the sidebar, in place of the Mac's menu bar: check an evidence file, open Set Up, and go back to
 *          the standard layout. Entries whose part is not registered are left out.
 * SRP/DRY check: Pass - three commands; each one's work belongs to its store.
 */
import { Component, computed, inject } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { SWAN_COMPARE, SWAN_DIALOGS, SWAN_SHELL } from '../desk/tokens';
import { MenuComponent } from '../kit/menu.component';
import { SCREEN_LOADERS } from './registered';

@Component({
  selector: 'swan-app-menu',
  imports: [MenuComponent],
  template: `<swan-menu [entries]="entries()" help="Menu" (picked)="run($event)"><span aria-hidden="true">🦢</span> Swan Singer</swan-menu>`,
  styles: `:host { display: flex; min-width: 0; } swan-menu { flex: 0 1 auto; }`,
})
export class AppMenuComponent {
  private readonly shell = inject(SWAN_SHELL);
  private readonly dialogs = inject(SWAN_DIALOGS);
  private readonly compare = inject(SWAN_COMPARE, { optional: true });

  protected readonly entries = computed<MenuEntry[]>(() => {
    const own: MenuEntry[] = [
      ...(this.compare ? [{ kind: 'item', id: 'evidence', label: 'Check Evidence File…' } as const] : []),
      ...(SCREEN_LOADERS.setUp ? [{ kind: 'item', id: 'setUp', label: 'Set Up Swan Singer…' } as const] : []),
    ];
    return [...own, ...(own.length ? [{ kind: 'divider' } as const] : []), { kind: 'item', id: 'leave', label: 'Use the Standard Layout' }];
  });

  protected async run(id: string): Promise<void> {
    if (id === 'evidence') await this.compare?.checkEvidence();
    if (id === 'setUp') this.shell.openPanel('setUp');
    if (id !== 'leave') return;
    const answer = await this.shell.leaveLayout();
    if ('problem' in answer && answer.code !== 'cancelled') await this.dialogs.ask({ title: 'The layout was not changed.', text: answer.problem, buttons: [{ id: 'ok', label: 'OK' }] });
  }
}
