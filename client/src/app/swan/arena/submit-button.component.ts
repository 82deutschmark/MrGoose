/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Submit button beside Send: hands every finished run on the page in for judging with one press, the page's own
 *          "Submit for judging?" included, and says how many went in. It starts no run and sends no prompt.
 * SRP/DRY check: Pass - finding and pressing the page's buttons is electron/swan/arena-page.js (handIn). Send is send-button.component.ts.
 */
import { Component, computed, input } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import type { ArenaTab } from './arena-tab';
import { DONE } from './page-jobs';

@Component({
  selector: 'swan-submit-button',
  imports: [ButtonDirective],
  template: `<button swanButton type="button" [disabled]="tab().busy() || !tab().pageMatches() || !ready()" [title]="help()" (click)="submit()">{{ label() }}</button>`,
  styles: ':host { display: inline-flex; flex: none; }',
})
export class SubmitButtonComponent {
  readonly tab = input.required<ArenaTab>();

  protected readonly ready = computed(() => this.tab().glance()?.handIn ?? null);
  protected readonly label = computed(() => { const count = this.ready()?.count ?? 0; return count > 1 ? `Submit ${count}` : 'Submit'; });
  protected readonly help = computed(() => {
    const ready = this.ready();
    if (!ready) return 'No finished run on the page to submit';
    return `Hands in ${ready.count === 1 ? 'the finished run' : `the ${ready.count} finished runs`} for judging${ready.cost === null ? '' : `, for ${ready.cost} energy`}.`;
  });

  protected submit(): void {
    const tab = this.tab();
    void tab.run(async job => {
      const { count, cost } = await job.ask('handIn', {}, tab.scenarioId());
      tab.note.set(`${count === 1 ? 'The run' : `${count} runs`} went in for judging. It cost ${cost} energy. Get Result shows the verdict.`);
      tab.saw(await job.ask('glance', {}));
      return DONE;
    });
  }
}
