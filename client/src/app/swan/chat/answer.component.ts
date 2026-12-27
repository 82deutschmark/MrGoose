/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One answer in a chat: what the model thought, folded; its text block by block or exactly as written; what went wrong; and the foot.
 * SRP/DRY check: Pass - AnswerRow and MarkupBlock in ChatTranscript.swift. Blocks come from core/markup.ts, fences have a component.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { ChatMessage, Origin } from '../contracts';
import { targetsInBlocks } from '../core/fillings';
import { markupOf } from '../core/markup';
import { IconComponent } from '../kit/icon.component';
import { AnswerFootComponent } from './answer-foot.component';
import { ChatArenaStore } from './chat-arena.store';
import { FenceComponent } from './fence.component';
import { FoldComponent } from './fold.component';
import { InlineTextComponent } from './inline-text.component';

@Component({
  selector: 'swan-answer',
  imports: [AnswerFootComponent, FenceComponent, FoldComponent, IconComponent, InlineTextComponent],
  host: { '[class.last]': 'isLast()' },
  template: `
    @if (message().reasoning; as thoughts) { <swan-fold [title]="isWriting() && !message().text ? 'Thinking' : 'Thought about it'" [text]="thoughts" /> }
    @if (asWritten()) { @if (message().text) { <div class="written">{{ message().text }}</div> } }
    @else {
      @for (block of blocks(); track $index) {
        @switch (block.kind) {
          @case ('text') { <swan-inline-text [text]="block.text" /> }
          @case ('heading') { <swan-inline-text class="heading" [class.one]="block.level === 1" [class.two]="block.level === 2" role="heading" [attr.aria-level]="block.level + 1" [text]="block.text" /> }
          @case ('item') { <div class="item" [style.padding-left.px]="indentOf(block.indent)"><span class="mark">{{ block.mark }}</span><swan-inline-text [text]="block.text" /></div> }
          @case ('quote') { <swan-inline-text class="quote" [text]="block.text" /> }
          @case ('rule') { <hr /> }
          @case ('table') {
            <div class="table"><table>
              @for (cells of block.rows; track $index; let isFirst = $first) { <tr>@for (cell of cells; track $index) { @if (isFirst) { <th><swan-inline-text [text]="cell" /></th> } @else { <td><swan-inline-text [text]="cell" /></td> } }</tr> }
            </table></div>
          }
          @case ('fence') { <swan-fence [block]="block" [target]="targets().get($index) ?? null" /> }
        }
      }
    }
    @if (message().problem; as problem) { <div class="problem"><swan-icon name="warning" [size]="13" /><span>{{ problem }}</span></div> }
    @if (!isWriting()) { <swan-answer-foot [message]="message()" [blocks]="blocks()" [origin]="origin()" /> }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 10px; min-width: 0; font-size: 14px; line-height: 1.5; }
    swan-fold { font-size: 12px; line-height: 1.35; }
    .written { white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; }
    .heading { padding-top: 4px; font-size: 15px; font-weight: 600; }
    .heading.one { font-size: 19px; }
    .heading.two { font-size: 17px; }
    .item { display: flex; gap: 7px; margin: -3px 0; }
    .mark { flex: none; min-width: 14px; color: var(--swan-quiet); text-align: right; font-variant-numeric: tabular-nums; }
    .quote { padding-left: 12px; border-left: 3px solid var(--swan-line); color: var(--swan-quiet); }
    hr { width: 100%; margin: 0; border: 0; border-top: 1px solid var(--swan-line); }
    .table { max-width: 100%; padding: 4px 10px; overflow-x: auto; border: 1px solid var(--swan-line); border-radius: 5px; }
    table { border-collapse: collapse; font-size: 13px; }
    th, td { padding: 3px 14px 3px 0; text-align: left; vertical-align: top; }
    th { border-bottom: 1px solid var(--swan-line); font-weight: 600; }
    .problem { display: flex; gap: 6px; color: var(--swan-problem); font-size: 12px; }
    .problem swan-icon { flex: none; margin-top: 2px; }
    .problem span { min-width: 0; white-space: pre-line; overflow-wrap: anywhere; user-select: text; }
    :host(:not(.last, :hover, :focus-within)) swan-answer-foot { opacity: 0; }
  `,
})
export class AnswerComponent {
  readonly message = input.required<ChatMessage>();
  readonly origin = input.required<Origin | null>();
  readonly asWritten = input.required<boolean>();
  readonly isLast = input.required<boolean>();
  readonly isWriting = input.required<boolean>();
  private readonly arena = inject(ChatArenaStore);

  protected readonly blocks = computed(() => markupOf(this.message().text));
  /** For the whole answer at once, because a short name such as "subject" counts for the surface named above it. */
  protected readonly targets = computed(() => {
    const tab = this.arena.tab(), scenario = tab.scenario();
    return this.arena.isOnScenario() && scenario ? targetsInBlocks(this.blocks(), tab.pageMatches() ? tab.form() : null, scenario) : new Map<number, never>();
  });
  protected indentOf(blanks: number): number { return Math.min(blanks, 12) * 7; }
}
