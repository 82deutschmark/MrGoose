/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Whether a picked model can be asked: a filled circle, a struck one or a dotted one, so it differs in shape and not in colour only.
 * SRP/DRY check: Pass - PresenceDot in ModelCard.swift. The words are in roles.ts.
 */
import { Component, computed, input } from '@angular/core';
import { PRESENCE_WORDS, type Presence } from './roles';

@Component({
  selector: 'swan-presence-dot',
  host: { '[class]': 'presence()', '[attr.title]': 'words()' },
  template: `
    <svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true" focusable="false">
      @switch (presence()) {
        @case ('there') { <circle cx="5" cy="5" r="4.5" fill="currentColor" /> }
        @case ('missing') { <circle cx="5" cy="5" r="4" /><path d="M2.2 7.8L7.8 2.2" /> }
        @case ('unknown') { <circle cx="5" cy="5" r="4" stroke-dasharray="1.6 1.55" /> }
      }
    </svg>
  `,
  styles: `
    :host { display: inline-flex; flex: none; justify-content: center; width: 9px; color: var(--swan-quiet); }
    :host(.there) { color: var(--swan-accent); }
    :host(.missing) { color: var(--swan-problem); }
    svg { fill: none; stroke: currentColor; stroke-width: 1.4; }
    .there svg { stroke: none; }
  `,
})
export class PresenceDotComponent {
  readonly presence = input.required<Presence>();
  protected readonly words = computed(() => { const words = PRESENCE_WORDS[this.presence()]; return words[0].toUpperCase() + words.slice(1); });
}
