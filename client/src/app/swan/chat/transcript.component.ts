/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The conversation: questions, answers and the line that says what is going on. It opens at its end and stays there while an
 *          answer grows, unless you scrolled up.
 * SRP/DRY check: Pass - Transcript in ChatTranscript.swift. One is made for each chat, so another chat opens at its own end.
 */
import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import type { Conversation } from '../contracts';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { SpinnerComponent } from '../models/spinner.component';
import { AnswerComponent } from './answer.component';
import { ChatStore } from './chat.store';
import { QuestionComponent } from './question.component';

/** How near its end the list has to be to go along with it. */
const NEAR_END = 40;

export function timerWords(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000)), parts = [Math.floor(seconds / 60) % 60, seconds % 60], hours = Math.floor(seconds / 3600);
  return [...(hours ? [hours, String(parts[0]).padStart(2, '0')] : [parts[0]]), String(parts[1]).padStart(2, '0')].join(':');
}

@Component({
  selector: 'swan-transcript',
  imports: [AnswerComponent, EmptyPaneComponent, QuestionComponent, SpinnerComponent],
  host: { tabindex: '0', role: 'log', 'aria-label': 'Conversation', '(scroll)': 'scrolled()' },
  template: `
    @if (chat().messages.length) {
      <div #list class="list">
        @for (message of chat().messages; track message.id; let index = $index, isLast = $last) {
          @if (message.role === 'user') { <swan-question [message]="message" /> }
          @else { <swan-answer [message]="message" [origin]="store.originAt(chat().id, index)" [asWritten]="store.asWritten()" [isLast]="isLast" [isWriting]="isLast && isAnswering()" /> }
        }
        @if (isAnswering()) { <div class="working"><swan-spinner [size]="14" /><span>{{ working() }}</span><span class="timer">{{ timer() }}</span></div> }
      </div>
    } @else { <swan-empty-pane emoji="💬" title="What are we working on?" [text]="hint()" /> }
  `,
  styles: `
    :host { display: block; flex: 1; min-height: 0; overflow: hidden auto; }
    :host:focus-visible { outline-offset: -2px; }
    .list { display: flex; flex-direction: column; gap: 14px; box-sizing: border-box; max-width: 760px; margin: 0 auto; padding: 16px 20px; }
    .working { display: flex; align-items: center; gap: 8px; color: var(--swan-quiet); }
    .timer { font-variant-numeric: tabular-nums; }
    swan-empty-pane { height: 100%; }
  `,
})
export class TranscriptComponent {
  readonly chat = input.required<Conversation>();
  /** What an empty chat says. */
  readonly hint = input.required<string>();
  protected readonly store = inject(ChatStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');
  private readonly now = signal(Date.now());
  private isAtEnd = true;

  protected readonly isAnswering = computed(() => this.store.busy() === this.chat().id);
  protected readonly timer = computed(() => timerWords(this.now() - this.store.began()));
  protected readonly working = computed(() => {
    const loading = this.store.loading();
    if (loading) return `Loading ${loading.name} on ${loading.source}. A big model can take minutes`;
    return this.chat().messages.at(-1)?.text ? 'Writing' : 'Thinking';
  });

  constructor() {
    const sizes = new ResizeObserver(() => { if (this.isAtEnd) this.toEnd(); }), clock = setInterval(() => { if (this.isAnswering()) this.now.set(Date.now()); }, 1000);
    let watched: HTMLElement | undefined;
    // The list is not there while the chat is empty.
    const look = new MutationObserver(() => {
      const list = this.list()?.nativeElement;
      if (list && list !== watched) { sizes.observe(list); watched = list; }
    });
    afterNextRender(() => {
      watched = this.list()?.nativeElement;
      if (watched) sizes.observe(watched);
      sizes.observe(this.host);
      look.observe(this.host, { childList: true });
      this.toEnd();
    });
    inject(DestroyRef).onDestroy(() => { sizes.disconnect(); look.disconnect(); clearInterval(clock); });
  }

  protected scrolled(): void { this.isAtEnd = this.host.scrollHeight - this.host.scrollTop - this.host.clientHeight < NEAR_END; }
  private toEnd(): void { this.host.scrollTop = this.host.scrollHeight; }
}
