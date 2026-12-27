/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The right half of Tape: the finished transcript as text, as JSON (only the agent's own run) or as cards, the buttons that take
 *          it elsewhere, what went wrong, and a line that says whether everything in it belongs together.
 * SRP/DRY check: Pass - TapeOutput, TapeOutputBar, TapeStatus and TapeCardRow in TapeView.swift. Nothing is built here.
 */
import { Component, computed, inject, signal } from '@angular/core';
import type { Segment } from '../contracts';
import { PutBackComponent } from '../desk/put-back.component';
import { SendMenuComponent } from '../desk/send-menu.component';
import { ButtonDirective } from '../kit/button.directive';
import { CardComponent } from '../kit/card.component';
import { ChipComponent } from '../kit/chip.component';
import { cardEmoji } from '../kit/emoji';
import { ExactTextComponent } from '../kit/exact-text.component';
import { IconComponent } from '../kit/icon.component';
import { NameLabelComponent } from '../kit/name-label.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { SegmentsComponent } from '../kit/segments.component';
import { TapeStore } from './tape.store';

const counted = (count: number): string => Math.trunc(count).toLocaleString();

@Component({
  selector: 'swan-tape-output',
  imports: [ButtonDirective, CardComponent, ChipComponent, ExactTextComponent, IconComponent, NameLabelComponent, ProblemBarComponent, PutBackComponent, SegmentsComponent, SendMenuComponent],
  template: `
    <div class="bar">
      <swan-segments boxName="View" [segments]="looks()" [value]="look()" (valueChange)="wanted.set($event)" />
      @if (shown(); as text) {
        <span class="buttons">
          <button swanButton type="button" title="Save the transcript as a file" aria-label="Save…" (click)="store.save(text, look() === 'json')"><swan-icon class="symbol" name="save" [size]="13" /><span class="word">Save…</span></button>
          <swan-send-menu screen="tape" [text]="text" />
          <swan-put-back screen="tape" [text]="text" />
          <button swanButton look="prominent" type="button" (click)="store.copy(text)">Copy</button>
        </span>
      }
    </div>
    <swan-problem-bar [text]="store.problem()" />
    @if (look() === 'cards') {
      <div class="cards" tabindex="0" role="region" aria-label="Cards">
        @for (card of store.result()?.cards ?? []; track card.index) {
          <swan-card>
            <div class="title">
              <swan-chip><swan-name-label [emoji]="emojiOf(card.kind)" [text]="card.badge" /></swan-chip>
              <span class="name" [title]="card.title">{{ card.title }}</span>
              @if (card.meta) { <span class="meta" [class.wrong]="card.isError">{{ card.meta }}</span> }
            </div>
            <pre>{{ card.body }}</pre>
          </swan-card>
        }
      </div>
    } @else {
      <div class="text"><swan-exact-text boxName="Transcript" [text]="shown() ?? ''" [editable]="false" /></div>
    }
    @if (status(); as status) {
      <div class="status">
        @for (count of status.counts; track $index) { <span>{{ count }}</span> }
        <span class="links" [class.wrong]="status.isWrong"><swan-icon [name]="status.isWrong ? 'warning' : 'check'" [size]="12" />{{ status.links }}</span>
      </div>
    }
  `,
  styles: `
    :host { container-type: inline-size; display: flex; flex-direction: column; min-width: 0; min-height: 0; background: var(--swan-panel); }
    .bar { display: flex; align-items: center; gap: 6px; flex: none; height: 30px; padding: 0 8px; border-bottom: 1px solid var(--swan-line); }
    .buttons { display: flex; align-items: center; gap: inherit; flex: none; margin-left: auto; }
    .symbol { display: none; }
    /* The word gives way to its symbol when Put Back leaves too little room for both. */
    @container (max-width: 470px) {
      .bar:has(swan-put-back button) { gap: 4px; padding: 0 5px; }
      .bar:has(swan-put-back button) .symbol { display: inline-flex; }
      .bar:has(swan-put-back button) .word { display: none; }
    }
    .text { --swan-box-size: 12px; display: flex; flex: 1; min-height: 0; }
    .cards { display: flex; flex-direction: column; gap: 6px; flex: 1; min-height: 0; padding: 8px; overflow: auto; background: var(--swan-ground); }
    .cards:focus-visible { outline-offset: -2px; }
    /* A long transcript has hundreds. Those out of sight are not laid out. */
    swan-card { flex: none; content-visibility: auto; contain-intrinsic-height: auto 90px; }
    .title { display: flex; align-items: center; gap: 6px; }
    swan-chip { flex: none; }
    .name { min-width: 0; overflow: hidden; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
    .meta { flex: none; margin-left: auto; color: var(--swan-quiet); font-size: 11px; }
    pre { margin: 5px 0 0; font: 11px/1.35 var(--swan-mono); font-variant-ligatures: none; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; }
    .status { display: flex; align-items: center; gap: 12px; flex: none; height: 22px; padding: 0 8px; overflow: hidden; border-top: 1px solid var(--swan-line); color: var(--swan-quiet); font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .links { display: inline-flex; align-items: center; gap: 4px; margin-left: auto; }
    .wrong { color: var(--swan-problem); }
  `,
})
export class TapeOutputComponent {
  protected readonly store = inject(TapeStore);
  protected readonly emojiOf = cardEmoji;
  protected readonly wanted = signal('text');
  /** An OpenClaw transcript has its format on the left, so JSON is there only for a run. */
  protected readonly looks = computed<Segment[]>(() => [
    { id: 'text', label: 'Text' }, ...(this.store.run() ? [{ id: 'json', label: 'JSON' }] : []), { id: 'cards', label: 'Cards' },
  ]);
  protected readonly look = computed(() => this.looks().some(look => look.id === this.wanted()) ? this.wanted() : 'text');
  /** null until there is a transcript. With the cards on the screen it is still the text that is copied. */
  protected readonly shown = computed(() => {
    const result = this.store.result();
    return (this.look() === 'json' ? result?.json : undefined) ?? result?.text ?? null;
  });
  protected readonly status = computed(() => {
    const result = this.store.result();
    if (!result) return null;
    const isRun = result.json !== undefined, broken = result.brokenTools + result.brokenLinks;
    return {
      counts: [...(isRun ? [`${counted(result.records)} tool calls`] : [`${counted(result.records)} records`, `${counted(result.toolPairs)} tool pairs`]), `about ${counted(result.tokens)} tokens`],
      isWrong: broken > 0,
      links: broken ? `${isRun ? 'Bad arguments' : 'Broken links'}: ${counted(broken)}` : isRun ? 'All arguments are JSON' : 'All linked up',
    };
  });
}
