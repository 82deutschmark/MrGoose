/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The operator's own computers on Tailscale, and looking on them for model servers. What is found joins the list by itself.
 * SRP/DRY check: Pass - TailscaleCard in ModelsView.swift. The main process leaves out phones, TVs, tagged and shared computers.
 */
import { Component, computed, inject } from '@angular/core';
import type { NetworkComputer } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI, machineEmoji } from '../kit/emoji';
import { NameLabelComponent } from '../kit/name-label.component';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { ServersStore } from './servers.store';
import { SpinnerComponent } from './spinner.component';

@Component({
  selector: 'swan-tailscale-panel',
  imports: [ButtonDirective, NameLabelComponent, PaneHeaderComponent, SpinnerComponent],
  template: `
    <swan-pane-header [emoji]="emoji" title="Tailscale">
      <button swanButton type="button" [disabled]="servers.looking().size > 0 || !mine().length" (click)="look(mine())">Look on All of Mine</button>
    </swan-pane-header>
    @if (servers.networkProblem(); as problem) { <p>{{ problem }}</p> }
    @for (one of servers.computers(); track one.address) {
      <div class="line" [class.offline]="!one.online">
        <swan-name-label [emoji]="machineEmoji(one.system)" [text]="one.name" />
        <span class="system">{{ one.online ? one.system : one.system + ', offline' }}</span>
        <span class="found">
          @if (servers.looking().has(one.address)) { <swan-spinner [size]="12" label="Looking" /> } @else {
            @if (servers.found().has(one.address)) { <span class="count">{{ servers.found().get(one.address) || 'Nothing' }} found</span> }
            @if (one.online) { <button swanButton type="button" (click)="look([one])">Look for Models</button> }
          }
        </span>
      </div>
    }
    <p>A server has to accept other machines: in LM Studio on that machine, turn on Serve on Local Network. Your own machines are looked at each time Swan Singer opens.</p>
  `,
  styles: `
    .line { display: flex; align-items: center; gap: 8px; min-height: 22px; padding: 0 12px; }
    .offline, .system, .count { color: var(--swan-quiet); }
    swan-name-label { flex: 1 1 0; }
    .system { flex: none; width: 130px; }
    .found { display: inline-flex; flex: none; align-items: center; justify-content: flex-end; gap: 8px; width: 200px; }
  `,
  styleUrl: './panel.css',
})
export class TailscalePanelComponent {
  protected readonly servers = inject(ServersStore);
  protected readonly emoji = EMOJI.tailscale;
  protected readonly machineEmoji = machineEmoji;
  protected readonly mine = computed(() => this.servers.computers().filter(one => one.online));

  protected look(computers: NetworkComputer[]): void {
    this.servers.problem.set(null);
    void this.servers.look(computers);
  }
}
