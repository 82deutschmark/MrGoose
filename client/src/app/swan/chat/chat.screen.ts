/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Chat screen, Ctrl+6: the conversation with its message box, the board of markers and the Arena page side by side. Opening it
 *          goes on with the scenario that is open in the Arena. Pictures dropped anywhere on the conversation are attached.
 * SRP/DRY check: Pass - ChatView.swift; places the parts of chat/ and the shared ones of the Arena and the markers.
 */
import { Component, DestroyRef, computed, inject } from '@angular/core';
import type { KeyRow, MenuEntry } from '../contracts';
import { SWAN_MARKERS, SWAN_SHELL } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { kept } from '../kit/kept';
import { MenuComponent } from '../kit/menu.component';
import { PanelEdgeComponent } from '../kit/panel-edge.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { MarkerColumnComponent } from '../markers/marker-column.component';
import { MarkerToggleComponent } from '../markers/marker-toggle.component';
import { ModelsStore } from '../models/models.store';
import { ServersStore } from '../models/servers.store';
import { ChatArenaStore } from './chat-arena.store';
import { ChatPageComponent } from './chat-page.component';
import { ChatStripComponent } from './chat-strip.component';
import { ChatStore } from './chat.store';
import { ComposerComponent } from './composer.component';
import { TranscriptComponent } from './transcript.component';

const USUAL_WIDTH = 560;
const WRITTEN = 'written', DELETE = 'delete';

@Component({
  selector: 'swan-chat-screen',
  imports: [ButtonDirective, ChatPageComponent, ChatStripComponent, ComposerComponent, IconComponent, MarkerColumnComponent, MarkerToggleComponent, MenuComponent, PanelEdgeComponent, ProblemBarComponent, TranscriptComponent],
  template: `
    <header>
      <h1>{{ chat.current()?.title ?? 'Chat' }}</h1>
      <button swanButton type="button" title="Start a new chat (Ctrl+N)" (click)="chat.newChat()"><swan-icon name="plus" [size]="12" />New Chat</button>
      <swan-marker-toggle />
      @if (!arena.isApart) { <button swanButton type="button" title="Show or hide the Arena page" [attr.aria-pressed]="arena.showsPage()" (click)="arena.showsPage.set(!arena.showsPage())">Show Page</button> }
      <swan-menu class="plain" label="More" help="More" [entries]="more()" (picked)="pick($event)"><swan-icon name="more" /></swan-menu>
    </header>
    <div class="columns" [class.with-markers]="markers.open()" [class.with-page]="arena.showsPage()">
      <section class="talk" [style.width.px]="arena.showsPage() ? width() : null" (dragover)="over($event)" (drop)="dropped($event)">
        @for (now of open(); track now.id) { <swan-transcript [chat]="now" [hint]="hint()" /> }
        <div class="foot">
          <swan-problem-bar [text]="chat.problem()" />
          <swan-composer />
          <swan-chat-strip />
        </div>
      </section>
      @if (arena.showsPage()) { <swan-panel-edge side="right" boxName="Width of the conversation" [size]="width()" [usual]="usual" (sizeChange)="width.set($event)" /> }
      @if (markers.open()) { <swan-marker-column screen="chat" /> }
      @if (arena.showsPage()) { <swan-chat-page /> }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: 100%; min-width: 0; min-height: 0; background: var(--swan-panel); }
    header { display: flex; flex: none; align-items: center; gap: 6px; height: 38px; padding: 0 12px; border-bottom: 1px solid var(--swan-line); }
    h1 { flex: 1; min-width: 0; overflow: hidden; font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
    button[aria-pressed="true"] { border-color: var(--swan-accent); background: color-mix(in srgb, var(--swan-accent) 14%, var(--swan-panel)); color: var(--swan-accent); }
    .columns { display: flex; flex: 1; min-height: 0; }
    .talk { display: flex; flex: 1 1 0; flex-direction: column; min-width: 360px; min-height: 0; }
    .with-page > .talk { flex: 0 1 auto; }
    .with-markers > .talk { min-width: 290px; }
    .foot { display: flex; flex: none; flex-direction: column; gap: 8px; box-sizing: border-box; width: 100%; max-width: 760px; margin: 0 auto; padding: 0 14px 8px; }
    swan-chat-page { flex: 1 1 0; min-width: 380px; }
    .with-markers > swan-chat-page { min-width: 200px; }
  `,
})
export class ChatScreen {
  protected readonly chat = inject(ChatStore);
  protected readonly arena = inject(ChatArenaStore);
  protected readonly markers = inject(SWAN_MARKERS);
  private readonly models = inject(ModelsStore);
  private readonly servers = inject(ServersStore);
  protected readonly width = kept('chat.panelWidth', USUAL_WIDTH);
  protected readonly usual = USUAL_WIDTH;

  /** A list of one, so another chat gets a transcript of its own, which opens at its own end. */
  protected readonly open = computed(() => { const now = this.chat.current(); return now ? [now] : []; });
  protected readonly more = computed<MenuEntry[]>(() => [
    { kind: 'item', id: WRITTEN, label: 'Show Answers as Written', ticked: this.chat.asWritten() }, { kind: 'divider' },
    { kind: 'item', id: DELETE, label: 'Delete Chat', danger: true, disabled: !this.chat.current()?.messages.length },
  ]);
  protected readonly hint = computed(() => {
    if (!this.chat.picked()) {
      return !this.models.choices().length && !this.servers.refreshing()
        ? 'First you need an assistant: a program that runs models, such as LM Studio, your OpenCode, or your own Claude Code. Look under Models.' : 'Pick an assistant below the message box.';
    }
    const scenario = this.chat.scenario();
    return scenario ? `${scenario.name}: say what you want in the boxes. The assistant sees the page, knows every marker, and fills them in. Then press Send, on the page or under Write.` : 'This chat is not about a scenario.';
  });

  constructor() {
    const row = (key: string, run: () => void): KeyRow => ({ key, ctrl: true, shift: false, alt: false, inText: true, run });
    const release = inject(SWAN_SHELL).keys([row('n', () => this.chat.newChat()), row('.', () => { const answering = this.chat.busy(); if (answering) this.chat.stop(answering); })]);
    inject(DestroyRef).onDestroy(release);
    this.arena.match();
    if (!this.models.choices().length) void this.models.refresh();
  }

  protected pick(id: string): void {
    if (id === WRITTEN) this.chat.asWritten.set(!this.chat.asWritten()); else if (id === DELETE) this.chat.delete(this.chat.selection());
  }

  protected over(event: DragEvent): void { if (event.dataTransfer?.types.includes('Files')) event.preventDefault(); }
  protected dropped(event: DragEvent): void {
    const files = [...event.dataTransfer?.files ?? []];
    if (!files.length) return;
    event.preventDefault();
    void this.chat.attach(files);
  }
}
