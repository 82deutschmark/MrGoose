/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Under an answer: who wrote it and how fast, whether the fallback stepped in, and what can be done with all of it.
 * SRP/DRY check: Pass - AnswerFoot in ChatTranscript.swift. One text of an answer has its own buttons in fence.component.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { ChatMessage, Origin } from '../contracts';
import { fillingsInBlocks } from '../core/fillings';
import { onlyFence, type MarkupBlock } from '../core/markup';
import { PutBackComponent } from '../desk/put-back.component';
import { SendMenuComponent } from '../desk/send-menu.component';
import { ButtonDirective } from '../kit/button.directive';
import { ChatArenaStore } from './chat-arena.store';
import { CopyButtonComponent } from './copy-button.component';
import { FallbackMarkComponent } from './fallback-mark.component';
import { PutMenuComponent } from './put-menu.component';

export function speedWords(speed: number): string { return `${speed.toFixed(speed < 10 ? 1 : 0)} tokens/s`; }

@Component({
  selector: 'swan-answer-foot',
  imports: [ButtonDirective, CopyButtonComponent, FallbackMarkComponent, PutBackComponent, PutMenuComponent, SendMenuComponent],
  template: `
    @if (message().text) {
      <swan-copy-button [text]="message().text" help="Copy the answer as written" />
      @if (named().length > 1) {
        <button swanButton type="button" title="Fills those boxes on the page. Pressing Send there stays yours." [disabled]="arena.isBusy()" (click)="arena.put(named())">Put All {{ named().length }} in Page</button>
      } @else if (!hasFence() && arena.isOnScenario()) { <swan-put-menu [text]="message().text" /> }
      <swan-put-back [text]="only()" screen="chat" [origin]="origin()" />
      <swan-send-menu [text]="only()" screen="chat" [origin]="origin()" />
    }
    <span class="who" [title]="who()">{{ who() }}</span>
    <swan-fallback-mark [message]="message()" />
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; color: var(--swan-quiet); font-size: 11px; }
    .who { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: pre; }
  `,
})
export class AnswerFootComponent {
  readonly message = input.required<ChatMessage>();
  readonly blocks = input.required<MarkupBlock[]>();
  /** The box this answer goes back to. Null when its question came from none. */
  readonly origin = input.required<Origin | null>();
  protected readonly arena = inject(ChatArenaStore);

  protected readonly hasFence = computed(() => this.blocks().some(block => block.kind === 'fence'));
  protected readonly only = computed(() => onlyFence(this.message().text));
  /** The texts that say where they go and are not there yet. */
  protected readonly named = computed(() => {
    const tab = this.arena.tab(), scenario = tab.scenario();
    if (!this.arena.isOnScenario() || !scenario) return [];
    return fillingsInBlocks(this.blocks(), tab.pageMatches() ? tab.form() : null, scenario)
      .filter(({ target, text }) => !('field' in target) || this.arena.field(target.field)?.value !== text);
  });
  protected readonly who = computed(() => { const { speaker, speed } = this.message(); return [speaker, speed === undefined ? null : speedWords(speed)].filter(Boolean).join('  '); });
}
