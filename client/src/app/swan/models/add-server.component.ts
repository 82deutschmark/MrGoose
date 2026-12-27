/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Adds a server by its address. The fields are emptied only once it is in the list.
 * SRP/DRY check: Pass - AddServerCard in ModelsView.swift. Which addresses are taken is electron/swan/server-list.cjs.
 */
import { Component, inject, signal } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { ServersStore } from './servers.store';

@Component({
  selector: 'swan-add-server',
  imports: [ButtonDirective, PaneHeaderComponent],
  template: `
    <swan-pane-header [emoji]="emoji" title="Add a Server" />
    <form class="fields" (submit)="add($event)">
      <input type="text" aria-label="Name" placeholder="Name, optional" autocomplete="off" spellcheck="false" [value]="name()" (input)="name.set($any($event.target).value)" />
      <input type="text" aria-label="Address" placeholder="192.168.1.5:1234" autocomplete="off" spellcheck="false" [value]="address()" (input)="address.set($any($event.target).value)" />
      <input type="password" aria-label="Key" placeholder="Key, only if the server wants one" autocomplete="off" [value]="key()" (input)="key.set($any($event.target).value)" />
      <button swanButton type="submit" [disabled]="!address().trim() || isAdding()">Add</button>
    </form>
  `,
  styles: `
    .fields { flex-direction: row; align-items: center; padding: 4px 8px; }
    input { flex: 1 1 0; }
  `,
  styleUrl: './panel.css',
})
export class AddServerComponent {
  private readonly servers = inject(ServersStore);
  protected readonly emoji = EMOJI.byAddress;
  protected readonly name = signal('');
  protected readonly address = signal('');
  protected readonly key = signal('');
  protected readonly isAdding = signal(false);

  protected async add(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.address().trim() || this.isAdding()) return;
    this.isAdding.set(true);
    const isAdded = await this.servers.add(this.name().trim(), this.address().trim(), this.key().trim());
    this.isAdding.set(false);
    if (isAdded) for (const field of [this.name, this.address, this.key]) field.set('');
  }
}
