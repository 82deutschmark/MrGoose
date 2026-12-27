/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Brings a page that was just opened to what its tab had: the scenario, the model, the copied texts, several models, and the
 *          site, in that order and once. Texts that find no empty form wait for the next one. Always inside a job; it sends nothing.
 * SRP/DRY check: Pass - settleIn of ArenaTab.swift. Filling and models are tab-fill.ts.
 */
import type { Filling } from '../contracts';
import { targetNamed } from '../core/fillings';
import type { ArenaTab, TabJob } from './arena-tab';
import { pause, problemOf } from './page-jobs';
import { bringModels, bringSite, putNow, setModels } from './tab-fill';
import { listed, pageModel, type Arrival } from './tab-state';

const WAITS = 'The page is showing an attempt. Press New on the page, and the copied text goes in by itself.';

export async function settleIn(tab: ArenaTab, job: TabJob): Promise<void> {
  const wanted = tab.arrival;
  // The operator went to another scenario while the text waits for a form in its own. It goes on waiting.
  if (!wanted || (wanted.needsForm && tab.scenarioId() !== wanted.scenario)) return;
  const trouble: string[] = [];
  /** What does not work is said at the end, and the rest is still done. */
  const attempt = async (work: () => Promise<unknown>): Promise<boolean> => {
    try { await work(); return true; } catch (error) {
      job.stillOn();
      trouble.push(problemOf(error).problem);
      return false;
    }
  };

  const scenario = tab.scenario();
  if (scenario && tab.form()?.scenario !== scenario.id) {
    // The page's own buttons do nothing for the first moment after it has loaded, so there is a second try.
    await pause(700);
    job.stillOn();
    if (await attempt(() => tab.open(scenario, job))) { /* there */ } else {
      trouble.length = 0;
      await attempt(() => tab.open(scenario, job));
    }
  }

  const known = new Set(tab.challenge()?.models.map(one => one.name));
  const several = wanted.models.filter(name => known.has(name));
  // What was kept can also be the page's words for no model at all.
  if (known.has(wanted.model)) await attempt(async () => {
    const { model } = await job.ask('look', {});
    if (model && !pageModel(model).endsWith(wanted.model)) await setModels(tab, [wanted.model], job);
  });

  if (wanted.texts.length) {
    if (!tab.pageMatches() || tab.scenarioId() !== wanted.scenario) trouble.push('The page did not go to the scenario of the text, so the text was not copied.');
    else {
      let isWaiting = false;
      // A copied text that cannot go in is still in the tab it came from, so this one does not wait for ever.
      await attempt(async () => { isWaiting = !await bringTexts(tab, wanted, job, trouble); });
      if (isWaiting) { tab.arrival = { ...wanted, needsForm: true }; tab.note.set(WAITS); return; }
    }
  }

  // Always, because the page says how many it has and not which. An attempt has no form to set up, so then it waits.
  if (several.length > 1) {
    tab.batch.set(several);
    tab.wantsModels.set(several);
    if (tab.form()?.fields.length) await attempt(() => bringModels(tab, job));
  }
  await attempt(() => bringSite(tab, job));
  tab.arrival = null;
  if (trouble.length) tab.problem.set(trouble.join(' '));
}

/** False when the page has no form to put them in. */
async function bringTexts(tab: ArenaTab, { texts }: Arrival, job: TabJob, trouble: string[]): Promise<boolean> {
  // The page opens the last attempt at a scenario, and that has no boxes.
  if (!tab.form()?.fields.length) tab.setForm((await job.ask('fresh', {})).form);
  const form = tab.form(), scenario = tab.scenario();
  if (!form?.fields.length || !scenario) return false;
  const lost: string[] = [], fillings = texts.flatMap(({ name, text }): Filling[] => {
    const target = targetNamed(name, form, scenario);
    if (!target && text) lost.push(name);
    return target ? [{ target, text }] : [];
  });
  const { warning } = await putNow(tab, fillings, true, job);
  if (warning) trouble.push(warning);
  if (lost.length) trouble.push(`There is no box here for ${listed(lost)}.`);
  return true;
}
