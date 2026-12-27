/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What the judge gave both attempts, criterion by criterion, with its notes.
 * SRP/DRY check: Pass - "Judged on" and ScoreRow in CompareView.swift.
 */
import { Component, input } from '@angular/core';
import { CardComponent } from '../kit/card.component';
import { EMOJI } from '../kit/emoji';
import { NameLabelComponent } from '../kit/name-label.component';
import { scoreWords, type ComparedScore } from './comparison';

@Component({
  selector: 'swan-compared-scores',
  imports: [CardComponent, NameLabelComponent],
  template: `
    <swan-card>
      <h3><swan-name-label [emoji]="judged" text="Judged on" /></h3>
      @for (score of scores(); track score.name) {
        <div class="score">
          <div><b>{{ score.name }}</b> @if (!score.isSame) { <span class="lit">not the same</span> }</div>
          <div class="pair">
            @for (side of [score.first, score.second]; track $index) {
              <div class="side"><span class="which">{{ $first ? 'First' : 'Second' }}</span><strong>{{ words(side) }}</strong> <span class="notes">{{ side?.analysis }}</span></div>
            }
          </div>
        </div>
      }
    </swan-card>
  `,
  styles: `
    :host { display: block; }
    .score { margin-top: 8px; user-select: text; }
    b { font-weight: 500; }
    strong { font-weight: 600; font-variant-numeric: tabular-nums; }
    .lit { color: var(--swan-lit); }
    .notes { color: var(--swan-quiet); white-space: pre-wrap; overflow-wrap: anywhere; }
  `,
  styleUrl: './pair.css',
})
export class ComparedScoresComponent {
  readonly scores = input.required<ComparedScore[]>();
  protected readonly judged = EMOJI.judged;
  protected readonly words = scoreWords;
}
