/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The chats under the screens in the sidebar, the one asked last first. The open one is marked for the sidebar with
 *          aria-current, so that the Chat row is not lit as well. A right click deletes one.
 * SRP/DRY check: Pass - ChatRows in ChatView.swift. Opening one and what the page does then is chat.store.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { Conversation } from '../contracts';
import { SWAN_DESK, SWAN_DIALOGS } from '../desk/tokens';
import { SpinnerComponent } from '../models/spinner.component';
import { ChatStore } from './chat.store';

@Component({
  selector: 'swan-chat-rows',
  imports: [SpinnerComponent],
  host: { '[class.narrow]': 'narrow()' },
  template: `
    @if (used().length) {
      <h2>{{ narrow() ? '💬' : 'Chats' }}</h2>
      @for (one of used(); track one.id) {
        <button type="button" [attr.aria-current]="one.id === lit() ? 'page' : null" [attr.aria-label]="one.title" [title]="helpOf(one)" (click)="chat.open(one.id)" (contextmenu)="ask($event, one)">
          <span>{{ narrow() ? one.title.slice(0, 2) : one.title }}</span>@if (chat.busy() === one.id) { <swan-spinner [size]="10" label="Being answered" /> }
        </button>
      }
    }
  `,
  styles: `
    :host { display: block; min-width: 0; padding: 0 6px; }
    h2 { padding: 10px 6px 3px; color: var(--swan-quiet); font-size: 11px; }
    button { display: flex; align-items: center; gap: 4px; width: 100%; min-height: 22px; padding: 2px 6px; border: 0; border-radius: 5px; background: none; text-align: left; cursor: default; }
    button:hover { background: color-mix(in srgb, var(--swan-chip) 60%, transparent); }
    button[aria-current] { background: var(--swan-control); color: var(--swan-on-accent); }
    span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    :host(.narrow) :is(h2, span) { text-align: center; }
  `,
})
export class ChatRowsComponent {
  readonly narrow = input.required<boolean>();
  protected readonly chat = inject(ChatStore);
  private readonly desk = inject(SWAN_DESK);
  private readonly dialogs = inject(SWAN_DIALOGS);

  protected readonly used = computed(() => this.chat.listed().filter(one => one.messages.length));
  protected readonly lit = computed(() => (this.desk.screen() === 'chat' ? this.chat.selection() : null));

  protected helpOf(one: Conversation): string { return [one.title, one.scenario?.name, this.chat.choiceFor(one)?.name].filter(Boolean).join('\n'); }

  protected async ask(event: MouseEvent, one: Conversation): Promise<void> {
    event.preventDefault();
    if (await this.dialogs.menuAt({ x: event.clientX, y: event.clientY }, [{ kind: 'item', id: 'delete', label: 'Delete Chat', danger: true }]) === 'delete') this.chat.delete(one.id);
  }
}
