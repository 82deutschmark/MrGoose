/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One version a model wrote in the drawer under Write, and putting it in the box that was used last.
 * SRP/DRY check: Pass - DrawerAnswer in ArenaDrawer.swift.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { ChatMessage, SwanArenaTab } from '../contracts';
import { onlyFence } from '../core/markup';
import { SendMenuComponent } from '../desk/send-menu.component';
import { ButtonDirective } from '../kit/button.directive';
import { SpinnerComponent } from '../models/spinner.component';
import { ChatArenaStore } from './chat-arena.store';
import { CopyButtonComponent } from './copy-button.component';
import { FallbackMarkComponent } from './fallback-mark.component';

@Component({
  selector: 'swan-drawer-answer',
  imports: [ButtonDirective, CopyButtonComponent, FallbackMarkComponent, SendMenuComponent, SpinnerComponent],
  template: `
    <div class="line"><b>Version {{ number() }}</b><swan-fallback-mark [message]="answer()" /><span class="who" [title]="answer().speaker ?? ''">{{ answer().speaker }}</span>@if (waiting()) { <swan-spinner [size]="10" label="Being written" /> }</div>
    @if (answer().text; as text) { <div class="text">{{ text }}</div> }
    @else if (!answer().problem) { <span class="who">{{ waiting() ? (answer().reasoning ? 'Thinking…' : waiting()) : 'No answer came.' }}</span> }
    @if (answer().problem; as problem) { <span class="problem">{{ problem }}</span> }
    @if (answer().text) {
      <div class="line">
        <button swanButton type="button" [disabled]="box() === null || waiting() !== null" [title]="box() === null ? 'Click in a box above first' : 'Replaces the draft for ' + tab().nameOf(box()!)" (click)="put()">Put in Box</button>
        <swan-send-menu [text]="only()" screen="arena" [origin]="origin()" />
        <swan-copy-button [text]="answer().text" />
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: 8px; border: 1px solid var(--swan-line); border-radius: 5px; background: var(--swan-panel); }
    .line { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .who { min-width: 0; overflow: hidden; color: var(--swan-quiet); text-overflow: ellipsis; }
    .line .who { flex: 1; white-space: nowrap; }
    .text { font-family: var(--swan-mono); white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; }
    .problem { color: var(--swan-problem); white-space: pre-line; overflow-wrap: anywhere; user-select: text; }
  `,
})
export class DrawerAnswerComponent {
  readonly tab = input.required<SwanArenaTab>();
  readonly answer = input.required<ChatMessage>();
  readonly number = input.required<number>();
  /** What it waits for while it is still being written. Null once it is done. */
  readonly waiting = input.required<string | null>();
  private readonly arena = inject(ChatArenaStore);
  protected readonly box = computed(() => this.tab().currentBox());
  protected readonly only = computed(() => onlyFence(this.answer().text));
  protected readonly origin = computed(() => { const box = this.box(); return box === null ? null : this.arena.originOf(box, this.tab()); });

  protected put(): void { const box = this.box(); if (box !== null) this.tab().setDraft(box, this.only()); }
}
