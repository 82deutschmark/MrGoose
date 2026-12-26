/*
 * Author: Claude Opus 5.6
 * Date: 26-Dec-2026
 * PURPOSE: The result side of the Tape screen: the transcript as text or as cards, its counts, any build problem, and
 *          the shared copy/send/save row. Draws long results a part at a time so the page stays quick; copying and
 *          sending always use the whole text.
 * SRP/DRY check: Pass - shows a TapeResult only; uses mg-seg and mg-text-actions.
 */
import { Component, computed, input, signal } from '@angular/core';
import { SegComponent } from '../ui/seg.component';
import { TapeResult } from './dash-engine';
import { TextActionsComponent } from './text-actions.component';

const TEXT_PART = 100_000;
const CARD_PART = 50;
const CARD_BODY = 5_000;

@Component({
  selector: 'mg-tape-result',
  imports: [SegComponent, TextActionsComponent],
  template: `
    <div class="row spread">
      <mg-seg [options]="looks" [(value)]="look" ariaLabel="Show the result as" />
      @if (result(); as built) {
        <div class="counts">
          <span>{{ built.records.toLocaleString('en') }} records</span>
          <span>{{ built.toolPairs.toLocaleString('en') }} tool pairs</span>
          <span>about {{ built.tokens.toLocaleString('en') }} tokens</span>
          @if (built.brokenTools) { <span class="bad">{{ built.brokenTools }} broken tool calls</span> }
          @if (built.brokenLinks) { <span class="bad">{{ built.brokenLinks }} broken links</span> }
          @if (!built.brokenTools && !built.brokenLinks) { <span class="good">All linked up</span> }
        </div>
      }
    </div>
    @if (problem()) {
      <p class="problem" role="alert">Could not build this: {{ problem() }}@if (result()) { <span> The last good result is still shown.</span> }</p>
    }
    <div class="view" tabindex="0" role="region" aria-label="Transcript">
      @if (look() === 'text') {
        <pre>{{ shownText() }}</pre>
        @if (hiddenText(); as hidden) {
          <button class="btn more" type="button" (click)="textLimit.set(textLimit() + textPart)">Show more ({{ hidden.toLocaleString('en') }} characters left)</button>
        }
      } @else {
        @for (card of shownCards(); track $index) {
          <article [class.error]="card.isError">
            <header>
              <span class="chip">{{ card.badge }}</span>
              <strong [title]="card.title">{{ card.title }}</strong>
              @if (card.isError) { <span class="bad">Error</span> }
              @if (card.meta) { <span class="muted">{{ card.meta }}</span> }
            </header>
            <pre>{{ card.shown }}</pre>
            @if (card.left) { <p class="muted">{{ card.left.toLocaleString('en') }} more characters in the Text view.</p> }
          </article>
        }
        @if (hiddenCards(); as hidden) {
          <button class="btn more" type="button" (click)="cardLimit.set(cardLimit() + cardPart)">Show more ({{ hidden }} cards left)</button>
        }
      }
    </div>
    <mg-text-actions from="tape" [text]="text()" />
  `,
  styles: [`
    :host { display: flex; flex-direction: column; gap: 10px; min-height: 0; flex: 1; }
    .counts { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: var(--fs-sm); color: var(--text-dim); font-variant-numeric: tabular-nums; }
    .good { color: var(--green); }
    .bad, .problem { color: var(--red); }
    .bad { font-size: var(--fs-sm); font-weight: 500; }
    .problem { font-size: var(--fs-md); overflow-wrap: anywhere; }
    .view { flex: 1; min-height: 240px; overflow: auto; padding: 12px; background: var(--surface); border: 1px solid var(--border-strong); border-radius: var(--radius); }
    pre { margin: 0; font: 12px/1.6 var(--mono); white-space: pre-wrap; overflow-wrap: anywhere; }
    .more { margin-top: 10px; }
    article { padding: 10px 0 12px; border-bottom: 1px solid var(--border); content-visibility: auto; contain-intrinsic-size: auto 120px; }
    article:first-child { padding-top: 0; }
    article.error { padding-left: 10px; border-left: 2px solid var(--red); }
    article header { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; font-size: var(--fs-sm); }
    article strong { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--fs-md); font-weight: 500; }
    article p { margin-top: 6px; font-size: var(--fs-sm); }
    article pre { color: var(--text-dim); }
  `],
})
export class TapeResultComponent {
  readonly result = input<TapeResult | null>(null);
  readonly problem = input('');

  readonly looks = [{ value: 'text', label: 'Text' }, { value: 'cards', label: 'Cards' }];
  readonly look = signal('text');
  readonly textPart = TEXT_PART;
  readonly cardPart = CARD_PART;
  readonly textLimit = signal(TEXT_PART);
  readonly cardLimit = signal(CARD_PART);

  readonly text = computed(() => this.result()?.text ?? '');
  readonly shownText = computed(() => this.text().slice(0, this.textLimit()));
  readonly hiddenText = computed(() => Math.max(0, this.text().length - this.textLimit()));
  readonly shownCards = computed(() => (this.result()?.cards ?? []).slice(0, this.cardLimit())
    .map(card => ({ ...card, shown: card.body.slice(0, CARD_BODY), left: Math.max(0, card.body.length - CARD_BODY) })));
  readonly hiddenCards = computed(() => Math.max(0, (this.result()?.cards.length ?? 0) - this.cardLimit()));
}
