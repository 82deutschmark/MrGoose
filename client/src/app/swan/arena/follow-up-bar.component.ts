/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The line under Write with what a prompt of the Library says next. It shows once the prompt's message was sent and the page is in
 *          that chat, and puts the next follow-up in the message box as a draft. It fills nothing in on the page and sends nothing.
 * SRP/DRY check: Pass - the follow-ups are the tab's, whether the chat goes on is TriesStore's.
 */
import { Component, computed, inject, input } from '@angular/core';
import { SWAN_TRIES } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { IconComponent } from '../kit/icon.component';
import { NameLabelComponent } from '../kit/name-label.component';
import type { ArenaTab } from './arena-tab';

@Component({
  selector: 'swan-follow-up-bar',
  imports: [ButtonDirective, IconComponent, NameLabelComponent],
  template: `
    @if (next(); as now) {
      <div class="line">
        <swan-name-label class="words" [emoji]="emoji" [text]="now.words" [title]="now.text" />
        <button swanButton type="button" title="Puts the prompt's next follow-up in the message box, under Write" [disabled]="tab().busy()" (click)="putIn()">Put In</button>
        <button swanButton look="plain" type="button" aria-label="Leave out the follow-ups that are left" [title]="'Leave out the ' + tab().followUps().length + ' that are left'" [disabled]="tab().busy()" (click)="tab().followUps.set([])"><swan-icon name="cross" [size]="10" /></button>
      </div>
    }
  `,
  styles: `
    :host { display: block; flex: none; min-width: 0; }
    .line { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 0 8px 5px; }
    .words { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `,
})
export class FollowUpBarComponent {
  readonly tab = input.required<ArenaTab>();
  private readonly tries = inject(SWAN_TRIES);
  protected readonly emoji = EMOJI.next;

  /** A chat has one box to write in. */
  private readonly box = computed(() => (this.tab().pageMatches() ? this.tab().form()?.fields.find(field => field.kind === null) ?? null : null));
  protected readonly next = computed(() => {
    const [text] = this.tab().followUps();
    return text && this.box() && this.tries.followedIn(this.tab()) ? { text, words: text.split(/\s+/).filter(Boolean).join(' ') } : null;
  });

  protected putIn(): void {
    const next = this.next(), box = this.box();
    if (!next || !box) return;
    this.tab().texts.replace(next.text, box);
    this.tab().followUps.update(([, ...rest]) => rest);
  }
}
