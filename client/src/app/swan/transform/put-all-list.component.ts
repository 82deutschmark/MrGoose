/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The boxes of the past submission in hand, each with a tick. Runs the chain on every ticked one separately and hands them
 *          all to the Arena's Write, as drafts: all of them, or none when one fails. Nothing is sent and the page is not touched.
 * SRP/DRY check: Pass - PutAllList in TransformPutAll.swift. Running is the Transform store, which box a text belongs to is the Desk.
 */
import { Component, type OnInit, computed, inject, input, output, signal } from '@angular/core';
import type { NamedText, PastInHand } from '../contracts';
import { fieldsOf, isProse, isSameSpot } from '../core/past-layout';
import { SWAN_DESK } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { TransformStore } from './transform.store';

const SHOWN = 200;

@Component({
  selector: 'swan-put-all-list',
  imports: [ButtonDirective, ProblemBarComponent],
  template: `
    <p>The chain runs on each ticked box separately.</p>
    <div class="boxes">
      @for (box of boxes(); track box.id) {
        <label>
          <input type="checkbox" [checked]="ticked().has(box.id)" (change)="tick(box.id)" />
          <span class="name">{{ box.isEdited ? box.field.name + ', as it is in Input' : box.field.name }}</span>
          <span class="text">{{ box.start }}</span>
        </label>
      }
    </div>
    <swan-problem-bar [text]="problem()" />
    <button swanButton look="prominent" type="button" [disabled]="!chosen().length || isRunning()" (click)="putBack()">{{ chosen().length === 1 ? 'Put 1 Box Back' : 'Put ' + chosen().length + ' Boxes Back' }}</button>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 8px; padding: 12px; }
    p { margin: 0; color: var(--swan-quiet); }
    .boxes { max-height: 340px; overflow: auto; }
    label { display: grid; grid-template: 17px 15px / 13px minmax(0, 1fr); align-items: center; column-gap: 6px; height: 38px; }
    input { grid-row: 1 / 3; }
    .name, .text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .text { color: var(--swan-quiet); font-size: 11px; }
    button { align-self: flex-end; }
  `,
})
export class PutAllListComponent implements OnInit {
  readonly past = input.required<PastInHand>();
  /** Everything went back, or was kept by the Desk with the reason. */
  readonly done = output<void>();
  private readonly desk = inject(SWAN_DESK);
  private readonly store = inject(TransformStore);
  protected readonly ticked = signal<ReadonlySet<string>>(new Set());
  protected readonly problem = signal<string | null>(null);
  protected readonly isRunning = signal(false);

  /** Typed messages have no box to go back to. The box that Input holds counts as it has been changed there. */
  protected readonly boxes = computed(() => {
    const { detail, summary } = this.past(), origin = this.desk.origin('transform'), input = this.store.input();
    // Another attempt at the same scenario has the same boxes, and Input may still hold that one's text.
    const held = origin?.attempt === summary.id && 'spot' in origin.box && input ? origin.box.spot : null;
    return fieldsOf(detail).flatMap(field => {
      const { spot } = field;
      if (!spot) return [];
      const text = held && isSameSpot(held, spot) ? input : field.text;
      const isEdited = !detail.sent.some(sent => sent.spot && isSameSpot(sent.spot, spot) && sent.text === text);
      return [{ id: JSON.stringify([spot.place, spot.copy, spot.field]), field: { ...field, text }, isEdited, start: [...text.slice(0, 2 * SHOWN)].slice(0, SHOWN).join('') }];
    });
  });
  protected readonly chosen = computed(() => this.boxes().filter(box => this.ticked().has(box.id)));

  ngOnInit(): void { this.ticked.set(new Set(this.boxes().filter(box => isProse(box.field.text)).map(box => box.id))); }

  protected tick(id: string): void {
    this.ticked.update(before => {
      const after = new Set(before);
      if (!after.delete(id)) after.add(id);
      return after;
    });
  }

  protected async putBack(): Promise<void> {
    const past = this.past(), fields: NamedText[] = this.chosen().map(box => box.field);
    this.isRunning.set(true);
    const made = await this.store.runOn(fields);
    this.isRunning.set(false);
    if ('problem' in made) { this.problem.set(`Nothing was put back. ${made.problem}`); return; }
    this.done.emit();
    await this.desk.putEveryBoxBack(made, past);
  }
}
