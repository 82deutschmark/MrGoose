/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What changes the form on the page of an Arena tab, always inside a job: filling in the drafts, texts from a model's answer
 *          with the surfaces they need, adding one surface, and setting the form up for one model, several models or a site. None of
 *          it sends anything: the page's "Launch Batch" only stages the models.
 * SRP/DRY check: Pass - fillNow, putNow and keepingTexts of ArenaModel.swift, setModels of Sending.swift, bringSite of
 *          SitesModel.swift. Which box a text is for is core/form-places.ts.
 */
import type { ArenaForm, FieldFill, FieldId, Filling, FormField, Place, ScenarioId, Spot } from '../contracts';
import { boxFor, fieldId, missingPlaces } from '../core/form-places';
import type { ArenaTab, TabJob } from './arena-tab';
import { Trouble } from './page-jobs';
import { boxName, plainLines } from './tab-drafts';
import { listed } from './tab-state';

const FILLED = 'The page has your text. Nothing is sent until you press Send, here or on the page.';

export const joined = (...parts: (string | null | undefined)[]): string => parts.filter(Boolean).join(' ');

const fillOf = (field: FormField, text: string): FieldFill => ({ key: field.key, label: field.label, place: field.place, service: field.service, was: field.value, text });

/** Fills the form with the drafts, or only with those of some boxes. Gives the page's warning. */
export async function fillNow(tab: ArenaTab, job: TabJob, only?: ReadonlySet<FieldId>): Promise<string | undefined> {
  const form = tab.form();
  if (!form || !tab.pageMatches()) return undefined;
  const changed = form.fields.flatMap(field => {
    const draft = tab.texts.draft(field);
    return draft === undefined || tab.texts.clashes(field) || only?.has(fieldId(field)) === false ? [] : [{ field, draft, text: plainLines(draft) }];
  });
  if (!changed.length) return undefined;
  const answer = await job.ask('fill', { fills: changed.map(({ field, text }) => fillOf(field, text)) }, form.scenario);
  tab.setForm(answer.form);
  for (const { field, draft, text } of changed) {
    if (answer.form.fields.some(now => fieldId(now) === fieldId(field) && now.value === text)) tab.texts.arrived(field, draft);
  }
  if (answer.warning) tab.problem.set(answer.warning); else tab.note.set(FILLED);
  return answer.warning;
}

const spotsOf = (fillings: Filling[]): Spot[] => fillings.flatMap(({ target }) => ('spot' in target ? [target.spot] : []));

/** Texts straight into the page's boxes, adding the surfaces that are missing first. The form is read again before that, because
 *  something may have been typed on the page itself. What an answer writes over stays in reach, unless it was an earlier answer. */
export async function putNow(tab: ArenaTab, fillings: Filling[], addMissing: boolean, job: TabJob): Promise<{ boxes: FieldId[]; warning?: string }> {
  tab.shared.showPage();
  const scenario = tab.scenario();
  if (!scenario) throw new Trouble('Open a challenge on the page first.');
  let form = await tab.readForm(job);
  if (!tab.pageMatches()) throw new Trouble('The page is on another scenario. Switch the page first.');
  if (!form.fields.length) throw new Trouble('The page is showing an attempt. Press New on the page, then Put in Page.');

  let trouble = '';
  const spots = spotsOf(fillings);
  let left = addMissing ? missingPlaces(spots, form, scenario) : [];
  for (const all = left.length; left.length;) {
    const [place] = left;
    tab.note.set(`Adding surface ${all - left.length + 1} of ${all}: ${place.label}`);
    try {
      const answer = await job.ask('addSurface', { service: place.service, place: place.label }, scenario.id);
      tab.setForm(answer.form);
      if (answer.warning) trouble = answer.warning;
    } catch (error) {
      job.stillOn();
      // Whatever is there by now still gets its text.
      trouble = error instanceof Error ? error.message : '';
      await tab.readForm(job);
      break;
    }
    form = tab.form() ?? form;
    const now = missingPlaces(spots, form, scenario);
    if (!tab.pageMatches() || now.length >= left.length) { trouble ||= `The page did not add ${place.label}. Add it there by hand.`; break; }
    left = now;
  }
  tab.note.set(null);
  form = tab.form() ?? form;

  const boxes = new Set<FieldId>(), homeless: string[] = [];
  const answerKey = (field: FormField) => `${scenario.id}|${fieldId(field)}`;
  for (const { target, text } of fillings) {
    const box = 'spot' in target ? boxFor(target.spot, form, scenario) : form.fields.find(field => fieldId(field) === target.field);
    if (!box) { homeless.push('spot' in target ? target.name : 'a box that is gone'); continue; }
    if (box.kind === null && tab.texts.draft(box) === undefined && box.value && box.value !== text && tab.answered.get(answerKey(box)) !== box.value) tab.texts.keepReplaced(box, box.value);
    tab.texts.replace(text, box);
    boxes.add(fieldId(box));
  }
  const warned = await fillNow(tab, job, boxes);
  for (const field of tab.form()?.fields ?? []) if (boxes.has(fieldId(field))) tab.answered.set(answerKey(field), field.value);
  const warning = joined(warned, trouble, homeless.length ? `Not filled in: ${listed(homeless)}.` : '');
  if (warning) tab.problem.set(warning);
  return { boxes: [...boxes], ...(warning ? { warning } : {}) };
}

/** One surface, with its menus set. */
export async function addSurface(tab: ArenaTab, place: Place, job: TabJob): Promise<void> {
  const { form, warning } = await job.ask('addSurface', { service: place.service, place: place.label }, tab.scenarioId());
  tab.setForm(form);
  if (warning) tab.problem.set(warning);
}

// ── Models and site ──

/** One name is a single model again. The texts in the form stay. */
export async function setModels(tab: ArenaTab, names: string[], job: TabJob): Promise<void> {
  if (!names.length) throw new Trouble('Pick at least one model.');
  const scenario = tab.form()?.scenario || tab.scenarioId();
  let skipped: string[] = [];
  await keepingTexts(tab, job, async () => {
    if (names.length === 1) await job.ask('model', { name: names[0] }, scenario); else skipped = (await job.ask('batch', { names }, scenario)).skipped ?? [];
  });
  tab.batch.set(names.length === 1 ? [] : names.filter(name => !skipped.includes(name)));
  if (skipped.length) tab.problem.set(joined(tab.problem() ?? '', `Left out, because the Arena has it closed right now: ${listed(skipped)}. The other models are set up.`));
  tab.wantsModels.set([]);
  tab.saw(await job.ask('glance', {}));
}

/** Sets the form up for the models this tab had before. Tried once for each load of the page. */
export async function bringModels(tab: ArenaTab, job: TabJob): Promise<void> {
  if (tab.wantsModels().length < 2) return;
  tab.didTryModels = true;
  await setModels(tab, tab.wantsModels(), job);
}

/** Runs something that changes the models, and puts back what the page drops from its boxes meanwhile. */
async function keepingTexts(tab: ArenaTab, job: TabJob, work: () => Promise<void>): Promise<void> {
  const before = tab.pageMatches() ? await tab.readForm(job) : null;
  let failure: unknown = null;
  try { await work(); } catch (error) { failure = error; }
  job.stillOn();
  // Also when it failed, because it may have got halfway.
  tab.seen.set(await job.ask('look', {}));
  const now = await tab.readForm(job);
  const trouble = before && now.scenario === before.scenario ? await putLostBack(tab, job, before, now) : '';
  if (failure) throw failure instanceof Trouble && trouble ? new Trouble(joined(failure.message, trouble), failure.code) : failure;
  if (trouble) tab.problem.set(trouble);
}

async function putLostBack(tab: ArenaTab, job: TabJob, before: ArenaForm, now: ArenaForm): Promise<string> {
  const full = before.fields.filter(field => field.value), found = (old: FormField) => now.fields.find(field => fieldId(field) === fieldId(old));
  const fills = full.flatMap(old => { const field = found(old); return field && !field.value ? [fillOf(field, old.value)] : []; });
  let trouble = '';
  if (fills.length) {
    const answer = await job.ask('fill', { fills }, now.scenario);
    tab.setForm(answer.form);
    trouble = answer.warning ?? '';
  }
  // A box that is gone altogether leaves its text under Write, where it can be seen and copied.
  for (const old of full) if (old.kind === null && !found(old) && tab.texts.draft(old) === undefined) {
    tab.texts.rescue(old);
    trouble = joined(trouble, `${boxName(old)} is gone from the page. Its text is under Write.`);
  }
  return trouble;
}

/** Chooses a site for the form, or none, and looks at the page right after, because Send goes by what was seen there. */
export async function chooseSite(tab: ArenaTab, site: string | null, scenario: ScenarioId, job: TabJob): Promise<void> {
  await job.ask('useSite', { site }, scenario);
  tab.wantsSite.set('');
  tab.saw(await job.ask('glance', {}));
}

/** The site this tab had before. While an attempt is showing there is no choice of sites, and then it waits for the next form. */
export async function bringSite(tab: ArenaTab, job: TabJob): Promise<void> {
  const wanted = tab.wantsSite();
  if (!wanted) return;
  const now = await job.ask('glance', {});
  if (now.site === null) return;
  tab.didTrySite = true;
  if (now.site.toLowerCase() !== wanted.toLowerCase()) return chooseSite(tab, wanted, tab.form()?.scenario || tab.scenarioId(), job);
  tab.wantsSite.set('');
  tab.saw(now);
}
