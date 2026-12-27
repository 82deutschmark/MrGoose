/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One question in a chat: its pictures, its words, cut short when they are long, and the exact text of what went along with it.
 * SRP/DRY check: Pass - QuestionRow in ChatTranscript.swift.
 */
import { Component, computed, inject, input, signal } from '@angular/core';
import type { ChatMessage } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { ChatStore } from './chat.store';
import { isLong } from './conversations';
import { CopyButtonComponent } from './copy-button.component';
import { FoldComponent } from './fold.component';
import { SentPictureComponent } from './sent-picture.component';

const listed = new Intl.ListFormat('en-US', { type: 'conjunction' });

@Component({
  selector: 'swan-question',
  imports: [ButtonDirective, CopyButtonComponent, FoldComponent, IconComponent, SentPictureComponent],
  template: `
    @if (message().pictures; as pictures) { <div class="pictures" tabindex="0" role="group" aria-label="Pictures">@for (picture of pictures; track picture.file) { <swan-sent-picture [picture]="picture" /> }</div> }
    @if (message().text; as text) {
      <div class="bubble">
        <div class="words" [class.cut]="isCut() && !isWhole()">{{ text }}</div>
        @if (isCut()) { <button swanButton look="plain" type="button" [attr.aria-expanded]="isWhole()" (click)="isWhole.set(!isWhole())">{{ isWhole() ? 'Show Less' : 'Show More' }}</button> }
      </div>
    }
    @if (message().seen?.length) { <swan-fold [title]="saw()" [text]="seen()" /> }
    @if (message().text; as text) {
      <div class="tools">
        <swan-copy-button [text]="text" />
        <button swanButton look="plain" type="button" aria-label="Use Again" title="Put this in the message box again" (click)="chat.addToDraft(text)"><swan-icon name="undo" [size]="12" /></button>
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; align-items: flex-end; gap: 5px; min-width: 0; padding-left: 50px; }
    .pictures { display: flex; gap: 8px; max-width: 100%; padding: 1px; overflow-x: auto; }
    .bubble { max-width: 100%; box-sizing: border-box; padding: 9px 13px; border-radius: 7px; background: var(--swan-chip); }
    .words { font-size: 14px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; }
    .cut { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 10; }
    .bubble button { margin: 4px 0 0 -4px; color: var(--swan-quiet); }
    .tools { display: flex; gap: 6px; color: var(--swan-quiet); }
    :host(:not(:hover, :focus-within)) .tools { opacity: 0; }
  `,
})
export class QuestionComponent {
  readonly message = input.required<ChatMessage>();
  protected readonly chat = inject(ChatStore);
  protected readonly isWhole = signal(false);
  protected readonly isCut = computed(() => isLong(this.message().text));
  protected readonly saw = computed(() => `Saw ${listed.format((this.message().seen ?? []).map(one => one.name))}`);
  protected readonly seen = computed(() => (this.message().seen ?? []).map(one => one.text).join('\n\n'));
}
