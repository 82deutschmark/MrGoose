/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: An assistant's work on a tab's page, in the same line as the owner's own clicks there. A tab does one thing at a time
 *          and refuses a second (arena/page-jobs.ts), and Chrome has one worker that answers "busy" at once. So a call waits
 *          here until the tab is free, calls of one tab run one after the other in the order they came, and a call that met a
 *          busy page tries again for about a minute before it gives up in words.
 * SRP/DRY check: Pass - arena.inLine of the Mac app, for the tools. What the work is belongs to the tool; the tab's own jobs stay
 *          in arena/.
 */
import type { Answer, SwanArenaTab, SwanTabId } from '../contracts';
import { isProblem, pause } from '../arena/page-jobs';
import { ToolTrouble } from './trouble';

const LOOK_EVERY_MS = 250;
const MOST_WAIT_MS = 60_000;
const STILL_BUSY = 'The app is still working in that tab. Try again in a moment.';

export class TabLines {
  /** Where the line of each tab ends now. */
  private readonly ends = new Map<SwanTabId, Promise<void>>();

  /** Gives the value of `work`, or throws its problem as a sentence. `work` is called again when the page was busy. */
  run<Value extends object>(tab: SwanArenaTab, work: () => Promise<Answer<Value>>): Promise<Value> {
    const turn = (this.ends.get(tab.id) ?? Promise.resolve()).then(() => whenFree(tab, work));
    const end = turn.then(() => undefined, () => undefined);
    this.ends.set(tab.id, end);
    void end.then(() => { if (this.ends.get(tab.id) === end) this.ends.delete(tab.id); });
    return turn;
  }
}

async function whenFree<Value extends object>(tab: SwanArenaTab, work: () => Promise<Answer<Value>>): Promise<Value> {
  const until = Date.now() + MOST_WAIT_MS;
  for (;;) {
    while (tab.busy()) {
      if (Date.now() > until) throw new ToolTrouble(STILL_BUSY);
      await pause(LOOK_EVERY_MS);
    }
    const answer = await work();
    if (!isProblem(answer)) return answer as Value;
    // Somebody got in between the look and the work: the owner, or another tab in the one Chrome.
    if (answer.code !== 'busy' || Date.now() > until) throw new ToolTrouble(answer.problem);
    await pause(LOOK_EVERY_MS);
  }
}
