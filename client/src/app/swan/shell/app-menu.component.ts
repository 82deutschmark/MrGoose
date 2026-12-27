/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The menu at the top of the sidebar, in place of the Mac's menu bar: open the list of past submissions, check an evidence
 *          file, open Set Up, and go back to the standard layout.
 * SRP/DRY check: Pass - four commands; each one's work belongs to its store.
 */
import { Component, computed, inject } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { SWAN_COMPARE, SWAN_DIALOGS, SWAN_PAST, SWAN_SHELL } from '../desk/tokens';
import { MenuComponent } from '../kit/menu.component';

@Component({
  selector: 'swan-app-menu',
  imports: [MenuComponent],
  template: `<swan-menu [entries]="entries()" help="Menu" (picked)="run($event)"><span aria-hidden="true">🦢</span> Swan Singer</swan-menu>`,
  styles: `:host { display: flex; min-width: 0; } swan-menu { flex: 0 1 auto; }`,
})
export class AppMenuComponent {
  private readonly shell = inject(SWAN_SHELL);
  private readonly dialogs = inject(SWAN_DIALOGS);
  private readonly compare = inject(SWAN_COMPARE);
  private readonly past = inject(SWAN_PAST);

  protected readonly entries = computed<MenuEntry[]>(() => [
    { kind: 'item', id: 'past', label: 'Past Submissions…', hint: 'Ctrl+Shift+O', disabled: !this.past.canOpenList() },
    { kind: 'item', id: 'evidence', label: 'Check Evidence File…' }, { kind: 'item', id: 'setUp', label: 'Set Up Swan Singer…' },
    { kind: 'divider' }, { kind: 'item', id: 'leave', label: 'Use the Standard Layout' },
  ]);

  protected async run(id: string): Promise<void> {
    if (id === 'past') this.past.openList();
    if (id === 'evidence') await this.compare.checkEvidence();
    if (id === 'setUp') this.shell.openPanel('setUp');
    if (id !== 'leave') return;
    const answer = await this.shell.leaveLayout();
    if ('problem' in answer && answer.code !== 'cancelled') await this.dialogs.ask({ title: 'The layout was not changed.', text: answer.problem, buttons: [{ id: 'ok', label: 'OK' }] });
  }
}
