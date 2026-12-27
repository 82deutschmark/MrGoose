/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The message box: the past attempt in hand, pictures that wait, the text, and under it bringing in a past attempt, attaching
 *          pictures, and Send or Stop. Send asks the assistant; it is not the Arena's Send and cannot reach it.
 * SRP/DRY check: Pass - Composer in ChatComposer.swift. Asking is chat-arena.store.ts, the exact box is kit/.
 */
import { Component, computed, inject } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { ExactTextComponent } from '../kit/exact-text.component';
import { IconComponent } from '../kit/icon.component';
import { PastButtonComponent } from '../past/past-button.component';
import { PastStripComponent } from '../past/past-strip.component';
import { ChatArenaStore } from './chat-arena.store';
import { ChatStore } from './chat.store';
import { WaitingPictureComponent } from './waiting-picture.component';

@Component({
  selector: 'swan-composer',
  imports: [ButtonDirective, ExactTextComponent, IconComponent, PastButtonComponent, PastStripComponent, WaitingPictureComponent],
  template: `
    <swan-past-strip screen="chat" />
    @if (chat.pictures().length) {
      <div class="pictures">@for (picture of chat.pictures(); track picture.id) { <swan-waiting-picture [picture]="picture" (removed)="chat.detach(picture.id)" /> }</div>
    }
    <swan-exact-text boxName="your message" font="plain" [text]="chat.draft()" [singleLine]="true" [tallest]="220" [placeholder]="hint()" (textChange)="chat.write($event)" (enter)="arena.ask()" (pictures)="chat.attach($event)" />
    <div class="tools">
      <swan-past-button screen="chat" />
      <button swanButton look="plain" type="button" aria-label="Attach Pictures" title="Attach pictures. You can also paste them or drop them here." (click)="files.click()">
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3l7.5-7.5" /></svg>
      </button>
      <input #files type="file" accept="image/*" multiple hidden (change)="picked(files)" />
      @if (chat.busy(); as answering) {
        <button class="round" type="button" aria-label="Stop" [title]="answering === chat.selection() ? 'Stop (Ctrl+.)' : 'Another chat is being answered. Stop it (Ctrl+.)'" (click)="chat.stop(answering)"><swan-icon name="stop" [size]="12" /></button>
      } @else {
        <button class="round" type="button" aria-label="Send" title="Send to the assistant (Return). Shift+Return begins a new line." [disabled]="!chat.canSend() || arena.isAsking()" (click)="arena.ask()">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 20V4M5 11l7-7 7 7" /></svg>
        </button>
      }
    </div>
  `,
  styles: `
    :host { --swan-box-size: 14px; --swan-box-pad: 10px; display: block; overflow: hidden; border: 1px solid var(--swan-line); border-radius: 8px; background: var(--swan-text-box); }
    :host:focus-within { border-color: var(--swan-control); }
    swan-exact-text { box-sizing: border-box; min-height: 40px; padding: 0 7px; }
    .pictures { display: flex; gap: 8px; padding: 8px; overflow-x: auto; }
    .tools { display: flex; align-items: center; gap: 10px; padding: 2px 11px 9px; }
    .tools svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .round { display: grid; place-items: center; width: 26px; height: 26px; margin-left: auto; padding: 0; border: 0; border-radius: 50%; background: var(--swan-accent); color: var(--swan-on-accent); cursor: default; }
    .round svg { stroke-width: 3; }
    .round:active { opacity: .7; }
    .round:disabled { background: var(--swan-chip); color: var(--swan-quiet); }
  `,
})
export class ComposerComponent {
  protected readonly chat = inject(ChatStore);
  protected readonly arena = inject(ChatArenaStore);
  protected readonly hint = computed(() => { const scenario = this.chat.scenario(); return scenario ? `Work on ${scenario.name}` : 'Ask anything'; });

  protected picked(box: HTMLInputElement): void {
    const files = [...box.files ?? []];
    box.value = '';   // so that the same picture can be picked again
    if (files.length) void this.chat.attach(files);
  }
}
