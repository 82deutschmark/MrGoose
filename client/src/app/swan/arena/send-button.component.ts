/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Send button with its cost. Its click handler is the one place in the whole layout that calls `send.press`: once for each
 *          press by hand, with a new id, and never again by itself whatever the answer is. Keys, menus, models and other screens
 *          cannot send.
 * SRP/DRY check: Pass - SendButton of Sending.swift. What stands in the way and what is said afterwards is tab-send.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { Answer, SendResult } from '../contracts';
import { SWAN_BRIDGE, SWAN_TRIES } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import type { ArenaTab } from './arena-tab';
import { endSend, startSend } from './tab-send';

/** The press went out and no answer came back, so nobody can say that it did not go in. */
const NO_ANSWER: SendResult = { result: 'unclear', at: '', cost: null, said: '' };

@Component({
  selector: 'swan-send-button',
  imports: [ButtonDirective],
  template: `
    <button swanButton type="button" [class.lit]="tab().litSend()" [disabled]="tab().busy() || !tab().pageMatches() || !state()" [title]="help()"
      (keydown)="holdBack($event)" (click)="send($event)">Send{{ cost() === null ? '' : ' · ' + cost() }}</button>
  `,
  styles: `
    :host { display: inline-flex; flex: none; }
    .lit { border-color: var(--swan-lit); box-shadow: 0 0 0 1px var(--swan-lit); }
  `,
})
export class SendButtonComponent {
  readonly tab = input.required<ArenaTab>();
  private readonly bridge = inject(SWAN_BRIDGE);
  private readonly tries = inject(SWAN_TRIES, { optional: true });

  protected readonly state = computed(() => this.tab().glance()?.send ?? null);
  protected readonly cost = computed(() => this.state()?.cost ?? null);
  protected readonly help = computed(() => {
    const cost = this.cost();
    return this.state() ? `Presses Send on the page once${cost === null ? '' : `, for ${cost} energy`}. Text that is not on the page yet has to go in first.` : 'The page has no form to send';
  });

  /** A key that is held down would press again and again. */
  protected holdBack(event: KeyboardEvent): void { if (event.repeat) event.preventDefault(); }

  protected async send(event: MouseEvent): Promise<void> {
    // Only by hand, and a double click is one press.
    if (!event.isTrusted || event.detail > 1) return;
    const tab = this.tab(), start = await startSend(tab);
    if (!start) return;
    let answer: Answer<SendResult>;
    try { answer = await this.bridge.send.press({ ...start.request, sendId: crypto.randomUUID() }); } catch { answer = NO_ANSWER; }
    await endSend(tab, start, answer, this.tries);
    await tab.pickLate();
  }
}
