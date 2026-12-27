/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The main window's half of Compare: finds the text of the two attempts that were picked and hands both whole to the Compare
 *          window or the Compare screen, and checks an evidence file when the menu asks for it. When that window cannot start, this one says so.
 * SRP/DRY check: Pass - CompareModel.swift without its window, which is compare-window.store.ts. The check itself is evidence.ts.
 */
import { Injectable, Injector, inject } from '@angular/core';
import type { Answer, CompareContent, CompareSide, PastAttempt, SwanCompare } from '../contracts';
import { SWAN_ARENA, SWAN_BRIDGE, SWAN_DIALOGS, SWAN_PAST } from '../desk/tokens';
import { checkEvidence, findingWords } from './evidence';

const EVIDENCE_KINDS = [{ name: 'Evidence', extensions: ['md'] }, { name: 'All Files', extensions: ['*'] }];

/** The Arena screen reads only when asked, so an attempt that is pending there may have its result in the past list by now. */
export const isOutdated = (here: Pick<PastAttempt, 'summary'>, past: PastAttempt): boolean => here.summary.outcome === 'Pending' && past.summary.outcome !== 'Pending';

/** The older one goes on the left, whichever was picked first. One without a date counts as older. */
export function olderFirst(one: PastAttempt, two: PastAttempt): [PastAttempt, PastAttempt] {
  const timeOf = ({ summary: { date } }: PastAttempt) => (date ? Date.parse(date) : -Infinity);
  return timeOf(one) > timeOf(two) ? [two, one] : [one, two];
}

@Injectable({ providedIn: 'root' })
export class CompareStore implements SwanCompare {
  private readonly bridge = inject(SWAN_BRIDGE);
  private readonly dialogs = inject(SWAN_DIALOGS);
  private readonly injector = inject(Injector);
  /** Goes up each time two were picked, so that a slow pair does not come after a later one. */
  private asked = 0;

  async show(one: PastAttempt, two: PastAttempt): Promise<void> {
    const mine = ++this.asked;
    const opened = await this.bridge.compare.show({ state: 'working' });
    if ('problem' in opened) { await this.cannotOpen(opened.problem); return; }
    const content = await this.read(one, two);
    if (mine !== this.asked) return;
    const shown = await this.bridge.compare.show(content);
    if ('problem' in shown) await this.cannotOpen(shown.problem);
  }

  async read(one: PastAttempt, two: PastAttempt): Promise<CompareContent> {
    const [first, second] = await Promise.all(olderFirst(one, two).map(attempt => this.sideOf(attempt)));
    return 'problem' in first ? { state: 'failed', sentence: first.problem } : 'problem' in second ? { state: 'failed', sentence: second.problem } : { state: 'pair', first, second };
  }

  private async cannotOpen(text: string): Promise<void> {
    await this.dialogs.ask({ title: 'The Compare window could not be opened', text, buttons: [{ id: 'ok', label: 'OK' }] });
  }

  /** What the Arena screen has read goes first, unless it is still without the result. */
  private async sideOf(attempt: PastAttempt): Promise<Answer<CompareSide>> {
    const { id, scenario, model } = attempt.summary;
    for (const tab of this.injector.get(SWAN_ARENA).tabs()) {
      const here = tab.attempts().find(known => known.summary.id === id);
      if (!here || isOutdated(here, attempt)) continue;
      const detail = tab.detailOf(id);
      if (detail) return { attempt: { ...attempt, summary: here.summary }, detail };
    }
    const detail = await this.injector.get(SWAN_PAST).detail(attempt);
    return 'problem' in detail ? { problem: `The text of the attempt at ${scenario} with ${model} could not be found.` } : { attempt, detail };
  }

  async checkEvidence(): Promise<void> {
    const chosen = await this.bridge.files.choose({ title: 'Choose an evidence file', what: 'file', kinds: EVIDENCE_KINDS });
    if ('problem' in chosen) { await this.cannotRead(chosen.problem); return; }
    const [file] = chosen.files;
    if (!file) return;
    const read = await this.bridge.files.readText(file.path);
    if ('problem' in read) { await this.cannotRead(read.problem); return; }
    await this.dialogs.ask({ ...findingWords(await checkEvidence(read.text)), buttons: [{ id: 'ok', label: 'OK' }] });
  }

  private async cannotRead(text: string): Promise<void> {
    await this.dialogs.ask({ title: 'The file could not be read', text, buttons: [{ id: 'ok', label: 'OK' }] });
  }
}
