/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The rows of one server in the table of models: loaded or only on disk, what it is, Load and Unload where the server is
 *          LM Studio, and the three roles.
 * SRP/DRY check: Pass - ModelLine in ModelsView.swift. Loading is servers.store.ts, the roles are role-button.component.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { ModelServer } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { RoleButtonComponent } from './role-button.component';
import { isOnDisk } from './roles';
import { ServersStore } from './servers.store';
import { SpinnerComponent } from './spinner.component';

@Component({
  selector: 'swan-server-models',
  imports: [ButtonDirective, RoleButtonComponent, SpinnerComponent],
  template: `
    @for (row of rows(); track row.model.id) {
      <div class="line">
        <span class="dot" [class.loaded]="!row.isOnDisk" aria-hidden="true"></span>
        <span class="name" [title]="row.model.name">{{ row.model.name }}</span>
        <span class="detail" [title]="row.model.detail">{{ row.isLoading ? 'Loading, can take minutes' : row.model.detail }}</span>
        @if (!row.model.canLoad && row.isOnDisk) {
          <span class="asked" title="On disk. The server loads it by itself when you ask it something, which can take minutes.">Loads when asked</span>
        } @else {
          <span class="state" [class.loaded]="!row.isOnDisk">@if (row.isWorking) { <swan-spinner [size]="12" /> } @else { {{ row.isOnDisk ? 'On disk' : 'Loaded' }} }</span>
          <span class="load">
            @if (row.model.canLoad) {
              @if (row.isLoading) {
                <button swanButton type="button" title="Stops waiting for it. LM Studio may still finish loading it." (click)="servers.stopLoading(server().url, row.model)">Stop</button>
              } @else {
                <button swanButton type="button" [disabled]="row.isWorking" (click)="servers.toggle(server().url, row.model)">{{ row.isOnDisk ? 'Load' : 'Unload' }}</button>
              }
            }
          </span>
        }
        <swan-role-button class="main" role="main" [choice]="row.choice" />
        <swan-role-button class="fallback" role="fallback" [choice]="row.choice" />
        <swan-role-button class="translator" role="translator" [choice]="row.choice" />
      </div>
    }
  `,
  styleUrl: './model-lines.css',
})
export class ServerModelsComponent {
  readonly server = input.required<ModelServer>();
  protected readonly servers = inject(ServersStore);
  protected readonly rows = computed(() => this.servers.choicesOf(this.server()).map(({ choice, model }) => {
    const isWorking = this.servers.isWorking(this.server().url, model);
    return { choice, model, isWorking, isOnDisk: isOnDisk(model), isLoading: isWorking && isOnDisk(model) };
  }));
}
