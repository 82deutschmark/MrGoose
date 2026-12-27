/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Two attempts next to each other with one sentence on what differs, the judge's scores, each box with its changes marked,
 *          copying the comparison and saving it as evidence. Fills its parent. What stands between its tags is shown while there is
 *          nothing to compare. It goes by its own width, so it is also right beside a list.
 * SRP/DRY check: Pass - CompareView.swift. What is shown is pair.ts, the cards are components of their own.
 */
import { Component, input, linkedSignal, signal } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { copyText } from '../kit/copy';
import { EMOJI } from '../kit/emoji';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { ComparedBoxComponent } from './compared-box.component';
import { ComparedScoresComponent } from './compared-scores.component';
import { ComparedSideComponent } from './compared-side.component';
import { comparisonText, type Comparison } from './comparison';
import type { ComparedPair } from './pair';

const REFUSED = 'Windows did not take the text. Another program may be holding the clipboard. Try again.';

@Component({
  selector: 'swan-compared-pair',
  imports: [ButtonDirective, ComparedBoxComponent, ComparedScoresComponent, ComparedSideComponent, ProblemBarComponent],
  template: `
    @if (pair().comparison(); as found) {
      <header>
        <h1>{{ found.headline }}</h1>
        @for (caution of found.cautions; track caution) { <p>{{ caution }}</p> }
        <div class="bar">
          <label title="Also show the long stretches that are the same in both"><input type="checkbox" [checked]="isWhole()" (change)="isWhole.set(!isWhole())" /> Whole Texts</label>
          <span class="room"></span>
          <button swanButton type="button" (click)="copy('comparison', text(found))">{{ copied() === 'comparison' ? 'Copied' : 'Copy Comparison' }}</button>
          <button swanButton type="button" title="Both attempts in full, with the date and a checksum, in one file you can read anywhere" (click)="pair().save()">Save Evidence…</button>
        </div>
      </header>
    }
    <swan-problem-bar [text]="refused() ?? pair().problem()" />
    @if (pair().saved(); as saved) {
      <div class="bar saved" role="status">
        <span class="room" [title]="saved.path">Saved as {{ pair().savedName() }}. Checksum {{ saved.checksum }}</span>
        <button swanButton type="button" title="Give it to someone else today, and you can prove later that the file is the same" (click)="copy('checksum', saved.checksum)">{{ copied() === 'checksum' ? 'Copied' : 'Copy Checksum' }}</button>
        <button swanButton type="button" (click)="pair().showSaved()">Show in Folder</button>
      </div>
    }
    @if (pair().comparison()) {
      @for (asked of [pair().asked()]; track asked) {
        <div class="cards" role="region" tabindex="0" aria-label="The two attempts">
          @if (pair().comparison(); as found) {
            <div class="heads"><swan-compared-side name="First" [side]="found.first" /><swan-compared-side name="Second" [side]="found.second" /></div>
            @if (found.scores.length) { <swan-compared-scores [scores]="found.scores" /> }
            @for (part of found.parts; track part.title) {
              @for (box of part.boxes; track $index) { <swan-compared-box [box]="box" [emoji]="part.title === 'Reply' ? emoji.reply : emoji.sent" [isWhole]="isWhole()" /> }
            }
          }
        </div>
      }
    } @else if (pair().working()) { <p class="working" role="status">Comparing…</p> }
    @else if (!pair().problem()) { <ng-content /> }
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; background: var(--swan-ground); font-size: 11px; container: pair / inline-size; }
    header { display: flex; flex: none; flex-direction: column; gap: 6px; padding: 8px; }
    h1 { font-size: 13px; user-select: text; }
    header p { margin: 0; color: var(--swan-quiet); }
    .bar { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .bar label { display: inline-flex; align-items: center; gap: 4px; }
    .bar button { flex: none; }
    .room { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; user-select: text; }
    .saved { flex: none; padding: 0 8px 6px; }
    .cards { display: flex; flex: 1; flex-direction: column; gap: 8px; min-height: 0; padding: 8px; overflow: auto; border-top: 1px solid var(--swan-line); }
    .cards > * { flex: none; }
    .heads { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
    .working { margin: auto; color: var(--swan-quiet); }
    @container pair (width < 680px) { .heads { grid-template-columns: minmax(0, 1fr); } }
  `,
})
export class ComparedPairComponent {
  readonly pair = input.required<ComparedPair>();
  protected readonly emoji = EMOJI;
  protected readonly text = (found: Comparison) => comparisonText(found);
  /** Long stretches that are the same are folded until the operator asks for them. */
  protected readonly isWhole = signal(false);
  protected readonly copied = linkedSignal<number, string | null>({ source: () => this.pair().asked(), computation: () => null });
  protected readonly refused = linkedSignal<number, string | null>({ source: () => this.pair().asked(), computation: () => null });

  protected async copy(what: string, text: string): Promise<void> {
    const isTaken = await copyText(text);
    this.refused.set(isTaken ? null : REFUSED);
    if (!isTaken) return;
    this.copied.set(what);
    setTimeout(() => { if (this.copied() === what) this.copied.set(null); }, 1500);
  }
}
