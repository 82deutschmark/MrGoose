/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One attempt in full, on Results and under the Arena's Attempts: what it was, how it was judged, every text that was sent, and
 *          the reply. Its head stays in place, so Compare With and Send To are always at hand. From RunDetailView in
 *          ResultsView.swift and CompareButton in CompareView.swift.
 * SRP/DRY check: Pass - which fields are shown is core/past-layout.ts, one text is copyable-text.component.ts, the menu and the list
 *          belong to Past.
 */
import { Component, type ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import type { PastAttempt, RunDetail, RunSummary } from '../contracts';
import { fieldsOf, twinsOf } from '../core/past-layout';
import { SWAN_COMPARE } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { CardComponent } from '../kit/card.component';
import { EMOJI } from '../kit/emoji';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { NameLabelComponent } from '../kit/name-label.component';
import { PopoverComponent } from '../kit/popover.component';
import { PastListComponent } from '../past/past-list.component';
import { PastSendMenuComponent } from '../past/past-send-menu.component';
import { CopyableTextComponent } from './copyable-text.component';
import { OutcomeLabelComponent, attemptDate } from './outcome-label.component';

@Component({
  selector: 'swan-run-detail',
  imports: [ButtonDirective, CardComponent, CopyableTextComponent, EmptyPaneComponent, NameLabelComponent, OutcomeLabelComponent, PastListComponent, PastSendMenuComponent, PopoverComponent],
  template: `
    @if (attempt(); as attempt) {
      <header>
        <h2>{{ attempt.summary.title || attempt.summary.scenario }}</h2>
        <div class="line">
          <swan-outcome-label [outcome]="attempt.summary.outcome" />
          <span class="model" [title]="attempt.summary.model">{{ attempt.summary.model }}</span>
          <span class="quiet">{{ dateOf(attempt.summary.date) }}</span>
          <span #face class="compare"><button swanButton type="button" title="Pick another attempt and see what differs" aria-label="Compare With…" aria-haspopup="dialog" [attr.aria-expanded]="isPicking()" (click)="isPicking.set(!isPicking())">
            <span class="words">Compare With…</span>
            <svg class="sign" width="14" height="12" viewBox="0 0 14 12" fill="none" stroke="currentColor" aria-hidden="true"><path d="M.5.5h13v11H.5zM7 .5v11" /></svg>
          </button></span>
          <swan-past-send-menu [attempt]="attempt" />
        </div>
        <swan-popover [open]="isPicking()" [anchor]="face" [width]="460" [height]="380" (openChange)="isPicking.set($event)">
          @if (isPicking()) { <swan-past-list [besides]="attempt.summary.id" (picked)="compareWith($event, attempt)" /> }
        </swan-popover>
      </header>
      <div #texts class="texts">
        @if (detail(); as detail) {
          @if (detail.criteria.length) {
            <swan-card>
              <swan-name-label class="strong" [emoji]="emoji.judged" text="Judged on" />
              @for (one of detail.criteria; track $index) {
                <div class="rule"><span class="name">{{ one.name }}</span>@if (one.score !== undefined) { <span class="score">{{ scoreOf(one.score) }}</span> }@if (one.analysis) { <p>{{ one.analysis }}</p> }</div>
              }
            </swan-card>
          }
          @for (field of fields(); track $index) { <swan-copyable-text [emoji]="emoji.sent" [title]="field.title" [detail]="field.alsoIn" [text]="field.text" /> }
          @if (detail.turns; as turns) {
            @for (turn of turns; track $index) { <swan-copyable-text [emoji]="turn.isYours ? emoji.sent : emoji.reply" [title]="turn.isYours ? 'You' : 'The agent'" [text]="turn.text" /> }
          } @else if (detail.reply) { <swan-copyable-text [emoji]="emoji.reply" title="Reply" [text]="detail.reply" /> }
        }
      </div>
    } @else { <swan-empty-pane [emoji]="emoji.attempts" title="Pick an attempt" /> }
  `,
  styles: `
    :host { display: flex; flex: 1 1 auto; flex-direction: column; container-type: inline-size; min-width: 0; min-height: 0; background: var(--swan-ground); }
    header { flex: none; padding: 8px; border-bottom: 1px solid var(--swan-line); }
    h2 { margin-bottom: 3px; font-size: 13px; overflow-wrap: anywhere; user-select: text; }
    .line { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 11px; }
    .line > * { flex: none; }
    .line > .model { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .quiet { color: var(--swan-quiet); font-variant-numeric: tabular-nums; }
    .compare { margin-left: auto; }
    .sign { display: none; }
    @container (max-width: 420px) { .words { display: none; } .sign { display: block; } }
    .texts { display: flex; flex: 1; flex-direction: column; gap: 8px; min-height: 0; padding: 8px; overflow: auto; }
    .texts > * { flex: none; }
    .strong, .name { font-weight: 600; }
    .rule { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 8px; margin-top: 6px; font-size: 11px; user-select: text; }
    .score { font-variant-numeric: tabular-nums; }
    p { grid-column: 1 / -1; margin: 0; color: var(--swan-quiet); white-space: pre-line; overflow-wrap: anywhere; }
  `,
})
export class RunDetailComponent {
  /** null while none is picked. */
  readonly summary = input.required<RunSummary | null>();
  /** null while it is being read. */
  readonly detail = input.required<RunDetail | null>();
  /** The challenge's short name. */
  readonly challenge = input.required<string>();

  private readonly compare = inject(SWAN_COMPARE);
  protected readonly emoji = EMOJI;
  protected readonly dateOf = attemptDate;
  protected readonly isPicking = signal(false);
  private readonly texts = viewChild<ElementRef<HTMLElement>>('texts');
  private readonly id = computed(() => this.summary()?.id ?? null);

  protected readonly attempt = computed((): PastAttempt | null => {
    const summary = this.summary();
    return summary && { summary, challenge: this.challenge() };
  });
  /** A conversation is shown in the order it was held, and not once more as separate texts. */
  protected readonly fields = computed(() => {
    const detail = this.detail();
    return detail ? fieldsOf(detail).filter(field => !detail.turns || field.spot).map(field => {
      const twins = twinsOf(field, detail).slice(1);
      return { title: field.name.charAt(0).toUpperCase() + field.name.slice(1), text: field.text, alsoIn: twins.length ? `also in ${twins.map(twin => twin.field.replaceAll('_', ' ')).join(', ')}` : '' };
    }) : [];
  });

  constructor() {
    // Another attempt starts at the top.
    effect(() => {
      this.id();
      const texts = this.texts()?.nativeElement;
      if (texts) texts.scrollTop = 0;
    });
  }

  protected scoreOf(score: number): string { return score.toLocaleString(); }

  protected compareWith(other: PastAttempt, attempt: PastAttempt): void {
    this.isPicking.set(false);
    void this.compare.show(attempt, other);
  }
}
