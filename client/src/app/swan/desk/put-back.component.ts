/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The button "Put Back", there only while the text belongs to a box in the Arena. It makes a draft under Write and
 *          changes nothing on the page.
 * SRP/DRY check: Pass - PutBackButton in Desk.swift. The way back is the Desk's.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { Origin, TakerId } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { SWAN_ARENA, SWAN_DESK } from './tokens';

@Component({
  selector: 'swan-put-back',
  imports: [ButtonDirective],
  template: `@if (from(); as origin) { <button swanButton look="prominent" type="button" [disabled]="!text()" [title]="help()" (click)="desk.putBack(text(), origin)">Put Back</button> }`,
  styles: `:host { display: inline-flex; flex: none; } :host:empty { display: none; }`,
})
export class PutBackComponent {
  readonly text = input.required<string>();
  readonly screen = input.required<TakerId>();
  /** Left out: the screen's own origin. null: it came from no box. */
  readonly origin = input<Origin | null>();
  protected readonly desk = inject(SWAN_DESK);
  private readonly arena = inject(SWAN_ARENA);

  protected readonly from = computed(() => { const given = this.origin(); return given === undefined ? this.desk.origin(this.screen()) : given; });
  protected readonly help = computed(() => {
    const origin = this.from();
    const tab = this.arena.tabs().length > 1 ? `, in the tab ${this.arena.front().title()}` : '';
    return origin ? `Put this back in ${origin.code}, ${origin.name}${tab}. It waits under Write until you put it in the page.` : '';
  });
}
