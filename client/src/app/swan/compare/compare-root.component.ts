/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Compare window: two attempts next to each other with one sentence on what differs, the judge's scores, each box with its
 *          changes marked, copying the comparison and saving it as evidence. An application of its own with no tokens and no
 *          HttpClient, started by shell/start.ts; it uses kit/, core/ and this folder only, so two pages never write one document.
 * SRP/DRY check: Pass - CompareView.swift. What is shown is compare-window.store.ts, the cards are components of their own.
 */
import { Component, ViewEncapsulation, inject, linkedSignal, provideBrowserGlobalErrorListeners, signal, type ApplicationConfig } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { copyText } from '../kit/copy';
import { DialogHostComponent } from '../kit/dialog-host.component';
import { EMOJI } from '../kit/emoji';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { CompareWindowStore } from './compare-window.store';
import { ComparedBoxComponent } from './compared-box.component';
import { ComparedScoresComponent } from './compared-scores.component';
import { ComparedSideComponent } from './compared-side.component';
import { comparisonText, type Comparison } from './comparison';

export const compareConfig: ApplicationConfig = { providers: [provideBrowserGlobalErrorListeners()] };

const REFUSED = 'Windows did not take the text. Another program may be holding the clipboard. Try again.';

@Component({
  selector: 'swan-compare-root',
  imports: [ButtonDirective, ComparedBoxComponent, ComparedScoresComponent, ComparedSideComponent, DialogHostComponent, EmptyPaneComponent, ProblemBarComponent],
  encapsulation: ViewEncapsulation.None,
  host: { class: 'swan-root swan-compare' },
  template: `
    @if (store.comparison(); as found) {
      <header>
        <h1>{{ found.headline }}</h1>
        @for (caution of found.cautions; track caution) { <p>{{ caution }}</p> }
        <div class="bar">
          <label title="Also show the long stretches that are the same in both"><input type="checkbox" [checked]="isWhole()" (change)="isWhole.set(!isWhole())" /> Whole Texts</label>
          <span class="room"></span>
          <button swanButton type="button" (click)="copy('comparison', text(found))">{{ copied() === 'comparison' ? 'Copied' : 'Copy Comparison' }}</button>
          <button swanButton type="button" title="Both attempts in full, with the date and a checksum, in one file you can read anywhere" (click)="store.save()">Save Evidence…</button>
        </div>
      </header>
    }
    <swan-problem-bar [text]="refused() ?? store.problem()" />
    @if (store.saved(); as saved) {
      <div class="bar saved" role="status">
        <span class="room" [title]="saved.path">Saved as {{ store.savedName() }}. Checksum {{ saved.checksum }}</span>
        <button swanButton type="button" title="Give it to someone else today, and you can prove later that the file is the same" (click)="copy('checksum', saved.checksum)">{{ copied() === 'checksum' ? 'Copied' : 'Copy Checksum' }}</button>
        <button swanButton type="button" (click)="store.showSaved()">Show in Folder</button>
      </div>
    }
    @if (store.comparison()) {
      @for (asked of [store.asked()]; track asked) {
        <main tabindex="0" aria-label="The two attempts">
          @if (store.comparison(); as found) {
            <div class="heads"><swan-compared-side name="First" [side]="found.first" /><swan-compared-side name="Second" [side]="found.second" /></div>
            @if (found.scores.length) { <swan-compared-scores [scores]="found.scores" /> }
            @for (part of found.parts; track part.title) {
              @for (box of part.boxes; track $index) { <swan-compared-box [box]="box" [emoji]="part.title === 'Reply' ? emoji.reply : emoji.sent" [isWhole]="isWhole()" /> }
            }
          }
        </main>
      }
    } @else if (store.working()) { <p class="working" role="status">Comparing…</p> }
    @else if (!store.problem()) { <swan-empty-pane [emoji]="emoji.attempts" title="Nothing to compare yet" text="Pick an attempt under Attempts, Results or Past, then press Compare With…" /> }
    <swan-dialog-host />
  `,
  styles: `
    .swan-compare { display: flex; flex-direction: column; height: 100vh; background: var(--swan-ground); font-size: 11px; }
    .swan-compare header { display: flex; flex: none; flex-direction: column; gap: 6px; padding: 8px; }
    .swan-compare h1 { font-size: 13px; user-select: text; }
    .swan-compare header p { margin: 0; color: var(--swan-quiet); }
    .swan-compare .bar { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .swan-compare .bar label { display: inline-flex; align-items: center; gap: 4px; }
    .swan-compare .bar button { flex: none; }
    .swan-compare .room { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; user-select: text; }
    .swan-compare .saved { flex: none; padding: 0 8px 6px; }
    .swan-compare main { display: flex; flex: 1; flex-direction: column; gap: 8px; min-height: 0; padding: 8px; overflow: auto; border-top: 1px solid var(--swan-line); }
    .swan-compare main > * { flex: none; }
    .swan-compare .heads { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
    .swan-compare .working { margin: auto; color: var(--swan-quiet); }
    @media (width < 680px) { .swan-compare .heads { grid-template-columns: minmax(0, 1fr); } }
  `,
  styleUrl: '../kit/swan.css',
})
export class CompareRoot {
  protected readonly store = inject(CompareWindowStore);
  protected readonly emoji = EMOJI;
  protected readonly text = (found: Comparison) => comparisonText(found);
  /** Long stretches that are the same are folded until the operator asks for them. */
  protected readonly isWhole = signal(false);
  protected readonly copied = linkedSignal<number, string | null>({ source: this.store.asked, computation: () => null });
  protected readonly refused = linkedSignal<number, string | null>({ source: this.store.asked, computation: () => null });

  constructor() { document.title = 'Compare'; }

  protected async copy(what: string, text: string): Promise<void> {
    const isTaken = await copyText(text);
    this.refused.set(isTaken ? null : REFUSED);
    if (!isTaken) return;
    this.copied.set(what);
    setTimeout(() => { if (this.copied() === what) this.copied.set(null); }, 1500);
  }
}
