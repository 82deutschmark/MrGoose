/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Models screen, Ctrl+7: Claude Code, OpenCode, then every server with its models in one table, the ones that are off last, then adding
 *          a server and looking on Tailscale. Opening it asks every server again; Ctrl+R does too. No model is asked here.
 * SRP/DRY check: Pass - places the panels. Ported from ModelsView.swift; the state is in the stores of models/.
 */
import { Component, DestroyRef, computed, inject } from '@angular/core';
import { SWAN_SHELL } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { AddServerComponent } from './add-server.component';
import { ClaudePanelComponent } from './claude-panel.component';
import { ModelsStore } from './models.store';
import { OpenCodePanelComponent } from './opencode-panel.component';
import { ServerPanelComponent } from './server-panel.component';
import { ServersStore } from './servers.store';
import { SpinnerComponent } from './spinner.component';
import { TailscalePanelComponent } from './tailscale-panel.component';

@Component({
  selector: 'swan-models-screen',
  imports: [AddServerComponent, ButtonDirective, ClaudePanelComponent, IconComponent, OpenCodePanelComponent, ProblemBarComponent, ServerPanelComponent, SpinnerComponent, TailscalePanelComponent],
  template: `
    <header>
      <h1>Models</h1>
      @if (servers.refreshing()) { <swan-spinner label="Looking" /> }
      <button swanButton look="plain" type="button" aria-label="Refresh" title="Ask every server again (Ctrl+R)" (click)="refresh()"><swan-icon name="refresh" /></button>
    </header>
    <swan-problem-bar [text]="servers.problem()" />
    <div class="list">
      <swan-claude-panel />
      <swan-opencode-panel />
      @for (server of ordered(); track server.url) { <swan-server-panel [server]="server" /> }
      <swan-add-server />
      <swan-tailscale-panel />
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: 100%; min-width: 0; min-height: 0; background: var(--swan-ground); }
    header { display: flex; flex: none; align-items: center; gap: 8px; height: 38px; padding: 0 12px; border-bottom: 1px solid var(--swan-line); background: var(--swan-panel); }
    h1 { margin-right: auto; font-size: 13px; }
    swan-problem-bar { background: var(--swan-panel); }
    .list { display: flex; flex: 1; flex-direction: column; gap: 10px; min-height: 0; padding: 12px; overflow: auto; }
    .list > * { flex: none; }
  `,
})
export class ModelsScreen {
  private readonly models = inject(ModelsStore);
  protected readonly servers = inject(ServersStore);
  protected readonly ordered = computed(() => {
    const all = this.servers.servers();
    return [...all.filter(server => !this.servers.isOff(server)), ...all.filter(server => this.servers.isOff(server))];
  });

  constructor() {
    inject(DestroyRef).onDestroy(inject(SWAN_SHELL).keys([{ key: 'r', ctrl: true, shift: false, alt: false, inText: true, run: () => this.refresh() }]));
    void this.models.refresh();
  }

  protected refresh(): void {
    this.servers.problem.set(null);
    void this.models.refresh();
  }
}
