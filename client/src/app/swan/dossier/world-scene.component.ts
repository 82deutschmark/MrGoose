/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One scenario of a world: its goal and summary, what only it says, and its markers as keys to copy.
 * SRP/DRY check: Pass - SceneCard in DossierView.swift.
 */
import { Component, input } from '@angular/core';
import type { WorldScene } from '../contracts';
import { CardComponent } from '../kit/card.component';
import { EMOJI } from '../kit/emoji';
import { CopyKeyComponent } from './copy-key.component';

@Component({
  selector: 'swan-world-scene',
  imports: [CardComponent, CopyKeyComponent],
  template: `
    <swan-card>
      <h3><span class="emoji" aria-hidden="true">{{ emoji.goal }}</span><span>{{ scene().name }}</span></h3>
      @if (scene().goal) { <p>{{ scene().goal }}</p> }
      @if (scene().summary) { <p class="quiet">{{ scene().summary }}</p> }
      @if (own().length) { <details><summary>Only in this scenario</summary><p>{{ own().join('\\n\\n') }}</p></details> }
      @if (scene().markers?.length) {
        <details>
          <summary>Markers of this scenario ({{ scene().markers!.length }})</summary>
          <div class="keys">@for (marker of scene().markers; track $index) { <swan-copy-key [text]="marker" /> }</div>
        </details>
      } @else { <p class="quiet small">No markers known yet. Opening this challenge on the Arena screen fetches them.</p> }
    </swan-card>
  `,
  styles: `
    :host { display: block; }
    h3 { display: flex; gap: 4px; font-size: 13px; }
    .emoji { flex: none; width: 18px; font-weight: 400; }
    p { max-width: 80ch; margin: 6px 0 0; white-space: pre-line; overflow-wrap: anywhere; }
    .quiet { color: var(--swan-quiet); }
    .small { font-size: 11px; }
    details { margin-top: 6px; }
    summary { width: fit-content; }
    .keys { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
  `,
})
export class WorldSceneComponent {
  readonly scene = input.required<WorldScene>();
  readonly own = input.required<string[]>();
  protected readonly emoji = EMOJI;
}
