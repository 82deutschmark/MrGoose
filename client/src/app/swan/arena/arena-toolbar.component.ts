/*
 * Author: Claude Opus 5.6; the Running button by Claude Mythos 5.2 (31-Dec-2026)
 * Date: 31-Dec-2026
 * PURPOSE: The Arena screen's bar: the challenge, the model drawer, the list of what is running, choosing a challenge, reading it again,
 *          the markers, the two switches of the page, and a menu with everything the Mac has in its Arena menu but Send, which only its
 *          own button does.
 * SRP/DRY check: Pass - the toolbar of ArenaView.swift, ArenaCommands and TabCommands. It only calls the store and the tab.
 */
import { Component, computed, inject } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { MenuComponent } from '../kit/menu.component';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { MarkerToggleComponent } from '../markers/marker-toggle.component';
import { ArenaChallengePickerComponent } from './arena-challenge-picker.component';
import { ArenaShared } from './arena-shared';
import { ArenaTabsStore } from './arena-tabs.store';

@Component({
  selector: 'swan-arena-toolbar',
  imports: [ArenaChallengePickerComponent, ButtonDirective, IconComponent, MarkerToggleComponent, MenuComponent, PaneHeaderComponent],
  template: `
    <swan-pane-header [title]="tab().challenge()?.name ?? 'Arena'">
      @if (tab().busy()) { <span class="busy" role="status" aria-label="Working on the page"></span> }
      <button swanButton type="button" title="Ask your own model about this scenario (Ctrl+J)" [disabled]="!tab().challenge()" (click)="store.toggleDrawer()">Ask a Model</button>
      <button swanButton type="button" [title]="'Show every tab and how it is doing, in place of the page (' + store.tabs().length + (store.tabs().length === 1 ? ' tab)' : ' tabs)')" [attr.aria-pressed]="store.showsList()" (click)="store.showsList.set(!store.showsList())">Running</button>
      <swan-challenge-picker (chosen)="tab().goTo($event)" (home)="tab().goTo(null)" />
      <button swanButton type="button" title="Read the challenge again (Ctrl+R)" [disabled]="tab().busy() || !tab().slug()" (click)="tab().refresh()"><swan-icon name="refresh" [size]="12" />Refresh</button>
      <swan-marker-toggle />
      <button swanButton type="button" title="Hide the page's side panels" [attr.aria-pressed]="shared.simple()" (click)="store.setSimple(!shared.simple())">Simple Page</button>
      <button swanButton type="button" [title]="shared.isApart ? 'Bring the Arena forward on the other screen' : 'Show or hide the Arena page'" [attr.aria-pressed]="shared.isApart ? null : shared.showsPage()" (click)="showPage()">Show Page</button>
      <swan-menu class="plain" label="More" help="More" [entries]="entries()" (picked)="pick($event)"><swan-icon name="more" /></swan-menu>
    </swan-pane-header>
  `,
  styles: `
    :host { display: block; flex: none; min-width: 0; border-bottom: 1px solid var(--swan-line); background: var(--swan-panel); }
    button[aria-pressed="true"] { border-color: var(--swan-accent); background: color-mix(in srgb, var(--swan-accent) 14%, var(--swan-panel)); color: var(--swan-accent); }
    .busy { width: 12px; height: 12px; border: 2px solid var(--swan-line); border-top-color: var(--swan-quiet); border-radius: 50%; animation: turn .9s linear infinite; }
    @keyframes turn { to { transform: rotate(1turn); } }
    @media (prefers-reduced-motion: reduce) { .busy { animation-duration: 4s; } }
  `,
})
export class ArenaToolbarComponent {
  protected readonly store = inject(ArenaTabsStore);
  protected readonly shared = inject(ArenaShared);
  protected readonly tab = this.store.front;

  protected readonly entries = computed<MenuEntry[]>(() => {
    const tab = this.tab(), isAlone = this.store.tabs().length === 1, hasNone = !tab.challenge();
    const item = (id: string, label: string, disabled: boolean, hint?: string): MenuEntry => ({ kind: 'item', id, label, disabled, ...(hint ? { hint } : {}) });
    return [
      item('refresh', 'Read the Challenge Again', !tab.slug() || tab.busy(), 'Ctrl+R'), item('result', 'Get Result', hasNone || tab.busy(), 'Ctrl+Shift+R'), { kind: 'divider' },
      item('ask', 'Ask a Model', hasNone, 'Ctrl+J'), { kind: 'divider' },
      item('new', 'New Tab', false, 'Ctrl+Alt+T'), item('copy', 'Copy This Tab', false), item('rename', 'Rename This Tab…', false),
      item('next', 'Next Tab', isAlone, 'Ctrl+Shift+]'), item('previous', 'Previous Tab', isAlone, 'Ctrl+Shift+['), item('close', 'Close Tab', isAlone, 'Ctrl+Alt+W'),
      { kind: 'divider' }, item('list', this.store.listIsUp() ? 'Back to the Page' : 'Show What Is Running', false, 'Ctrl+Alt+L'),
    ];
  });

  private readonly works: Record<string, () => unknown> = {
    refresh: () => this.tab().refresh(), result: () => this.tab().getResult(), ask: () => this.store.toggleDrawer(),
    new: () => this.store.add(), copy: () => this.store.copy(this.tab(), 1), next: () => this.store.step(1), previous: () => this.store.step(-1), close: () => this.store.close(this.tab()),
    list: () => this.store.toggleList(),
    // One tab alone has its row only above the page, and the row asks for the name.
    rename: () => { this.shared.showPage(); this.store.renaming.set(this.tab().id); },
  };
  protected showPage(): void { if (this.shared.isApart) void this.tab().bringForward(); else this.shared.showsPage.set(!this.shared.showsPage()); }
  protected pick(id: string): void { this.works[id]?.(); }
}
