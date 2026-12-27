/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The sign that the fallback wrote an answer, with the reason. In Chat and in the Arena's drawer.
 * SRP/DRY check: Pass - `whyFallback` in ChatTranscript.swift.
 */
import { Component, computed, input } from '@angular/core';
import type { ChatMessage } from '../contracts';
import { EMOJI } from '../kit/emoji';

@Component({
  selector: 'swan-fallback-mark',
  template: `@if (why(); as reason) { <span role="img" aria-label="The fallback answered" [title]="reason">{{ emoji }}</span> }`,
  styles: `:host { display: inline-flex; flex: none; } :host:empty { display: none; }`,
})
export class FallbackMarkComponent {
  readonly message = input.required<ChatMessage>();
  protected readonly emoji = EMOJI.fallback;
  protected readonly why = computed(() => {
    const { byFallback, passedOver } = this.message();
    return byFallback ? ['The model you asked did not answer, so the fallback did.', passedOver].filter(Boolean).join('\n') : null;
  });
}
