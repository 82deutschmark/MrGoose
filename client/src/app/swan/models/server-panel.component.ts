/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One server on the Models screen: its header with where it is and what is wrong, Start Server for this computer, the key and
 *          Remove, and its models. A server that is off is a bare quiet header without a panel around it.
 * SRP/DRY check: Pass - ServerCard and ServerHeader in ModelsView.swift. What the buttons do is servers.store.ts. A key goes one
 *          way only: this never learns more of it than that there is one.
 */
import { Component, ElementRef, computed, inject, input, signal } from '@angular/core';
import type { MenuEntry, ModelServer } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { MenuComponent } from '../kit/menu.component';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { PopoverComponent } from '../kit/popover.component';
import { ServerModelsComponent } from './server-models.component';
import { ServersStore, hostOf } from './servers.store';
import { SpinnerComponent } from './spinner.component';

@Component({
  selector: 'swan-server-panel',
  imports: [ButtonDirective, IconComponent, MenuComponent, PaneHeaderComponent, PopoverComponent, ServerModelsComponent, SpinnerComponent],
  host: { '[class.off]': "state().state === 'off'" },
  template: `
    <swan-pane-header [emoji]="servers.emojiOf(server())" [title]="server().name" [detail]="detail()">
      @if (canStart()) { <button swanButton type="button" [disabled]="servers.starting()" (click)="servers.startStudio()">{{ servers.starting() ? 'Starting…' : 'Start Server' }}</button> }
      <swan-menu class="plain" [label]="'Options for ' + server().name" help="Options" [entries]="options()" (picked)="choose($event)"><swan-icon name="more" /></swan-menu>
    </swan-pane-header>
    @switch (state().state) {
      @case ('checking') { <p><swan-spinner label="Checking" /></p> }
      @case ('refused') { <p>{{ refusal() }}</p> }
      @case ('on') {
        <swan-server-models [server]="server()" />
        @if (!servers.modelsOf(server()).length) { <p>No models are downloaded or ready.</p> }
      }
    }
    <swan-popover [open]="isAskingKey()" [anchor]="host" [width]="340" (openChange)="isAskingKey.set($event)">
      <form (submit)="saveKey($event, field.value)">
        <h3>Key for {{ server().name }}</h3>
        <input #field type="password" autocomplete="off" placeholder="Key" aria-label="Key" />
        <span class="words">Kept in this computer's protected storage and sent only to this server. Leave it empty to remove the key.</span>
        <div><button swanButton type="button" (click)="isAskingKey.set(false)">Cancel</button><button swanButton look="prominent" type="submit">Save</button></div>
      </form>
    </swan-popover>
  `,
  styleUrl: './panel.css',
})
export class ServerPanelComponent {
  readonly server = input.required<ModelServer>();
  protected readonly servers = inject(ServersStore);
  protected readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly isAskingKey = signal(false);

  protected readonly state = computed(() => this.servers.stateOf(this.server().url));
  protected readonly canStart = computed(() => { const now = this.state(); return now.state === 'off' && now.canStart; });
  protected readonly refusal = computed(() => { const now = this.state(); return now.state === 'refused' ? now.reason : ''; });
  protected readonly detail = computed(() => { const now = this.state(); return [hostOf(this.server().url), now.state === 'off' ? now.reason : ''].filter(Boolean).join('   '); });
  protected readonly options = computed<MenuEntry[]>(() => {
    const { hasKey, from } = this.server();
    return [{ kind: 'item', id: 'key', label: hasKey ? 'Change Key…' : 'Add Key…' }, ...(from === 'here' ? [] : [{ kind: 'item', id: 'remove', label: 'Remove', danger: true } as const])];
  });

  protected choose(id: string): void {
    if (id === 'key') this.isAskingKey.set(true);
    else void this.servers.remove(this.server().url);
  }

  protected saveKey(event: Event, key: string): void {
    event.preventDefault();
    this.isAskingKey.set(false);
    void this.servers.setKey(this.server().url, key.trim());
  }
}
