/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Text that comes back under Write: a whole past attempt with Use Again, or single texts with Put Back. Both only write
 *          drafts. Use Again goes to the attempt's scenario and adds the surfaces it needs, but nothing goes into the page's boxes
 *          until Put in Page is pressed.
 * SRP/DRY check: Pass - ArenaReturns.swift. Which box a text belongs in is core/form-places.ts.
 */
import type { Answer, ArenaForm, Done, FormField, NamedText, Origin, PastInHand, Scenario } from '../contracts';
import { MARKERS_PLACE, boxFor, fieldId, missingPlaces } from '../core/form-places';
import { isSameSpot } from '../core/past-layout';
import { scenarioCode } from '../core/surfaces';
import type { ArenaTab, TabJob } from './arena-tab';
import { DONE, Trouble, isProblem, problemOf } from './page-jobs';
import { boxName } from './tab-drafts';
import { listed } from './tab-state';

/** A past attempt that could not be put back whole. The texts may have been changed on the way here, so they stay in reach. */
export interface Unfinished {
  past: PastInHand; reason: string;
  /** Those still without a box. */
  texts: NamedText[];
}

/** Every text of a past attempt, back into its box. What a prompt says next waits beside it. */
export function useAgain(tab: ArenaTab, past: PastInHand): Promise<void> {
  tab.followUps.set(past.followUps ?? []);
  tab.followUpsAfter = past.detail.sent.find(text => !text.spot)?.text ?? null;
  return take(tab, past, past.detail.sent, !past.ticked);
}

/** Only what is left, so whatever was changed in the other boxes since then stays. */
export function carryOn(tab: ArenaTab, unfinished: Unfinished): Promise<void> { return take(tab, unfinished.past, unfinished.texts, false); }

async function take(tab: ArenaTab, past: PastInHand, texts: NamedText[], isWhole: boolean): Promise<void> {
  tab.pane.set('write');
  tab.shared.showsPage.set(true);
  tab.unfinished.set(null);
  const mine = { past, texts };
  tab.placing = mine;
  const answer = await tab.run(async job => {
    tab.unfinished.set(null);
    tab.placing = mine;   // a job that was still running may have cleared or set it
    await place(tab, past, texts, isWhole, job);
    return DONE;
  }, true);
  // When the page was loaded again, the tab has said so already.
  if (tab.placing !== mine) return;
  tab.placing = null;
  if (!isProblem(answer)) return;
  tab.unfinished.set({ past, texts, reason: answer.problem });
  if (tab.problem() === answer.problem) tab.problem.set(null);   // said once
}

/** The scenario of an attempt, by its whole name first, because that is surer than the code. */
function scenarioOf(past: PastInHand, scenarios: Scenario[]): Scenario | undefined {
  return scenarios.find(one => one.name === past.summary.title) ?? scenarios.find(one => scenarioCode(one) === past.summary.scenario);
}

/** A scenario without surfaces has a single box, for the message itself. */
function boxOf(text: NamedText, sent: NamedText[], form: ArenaForm, scenario: Scenario): FormField | null {
  if (text.spot) return boxFor(text.spot, form, scenario);
  return sent.length === 1 && form.fields.length === 1 && text.name.startsWith('Message') ? form.fields[0] : null;
}

/** `isWhole` also empties the boxes beside those texts that the attempt had left empty. */
async function place(tab: ArenaTab, past: PastInHand, texts: NamedText[], isWhole: boolean, job: TabJob): Promise<void> {
  const challenge = tab.challenge();
  if (!challenge || !tab.page()?.slug) throw new Trouble(`Open the challenge ${past.challenge} on the page first, then press Use Again.`);
  if (past.challenge !== challenge.slug) throw new Trouble(`This attempt is from another challenge. Open ${past.challenge} on the page first, then press Use Again.`);
  const scenario = scenarioOf(past, challenge.scenarios);
  if (!scenario) throw new Trouble(`This challenge has no scenario called ${past.summary.scenario}.`);
  tab.scenarioId.set(scenario.id);
  let form = await tab.readForm(job);
  if (form.scenario !== scenario.id) { await tab.open(scenario, job); form = tab.form() ?? form; }
  if (form.scenario !== scenario.id) throw new Trouble('The page may be asking you something first. Answer it there, then press Use Again.');
  // The page opens the last attempt at a scenario, and that has no boxes to put anything in.
  if (!form.fields.length) throw new Trouble('The page is showing a past attempt. Press New on the page, then press Use Again.');

  const before = new Set(form.fields.map(fieldId));
  let trouble = '';
  try { await addMissing(tab, texts, scenario, job); } catch (error) {
    job.stillOn();
    trouble = problemOf(error).problem;
    await tab.readForm(job);   // it may have changed before it failed
  }
  form = tab.form() ?? form;
  if (form.scenario !== scenario.id || tab.challenge()?.slug !== challenge.slug) throw new Trouble('The page moved to another scenario. Press Use Again to carry on.');

  const { sent } = past.detail, homeless: NamedText[] = [];
  for (const text of texts) {
    const box = boxOf(text, sent, form, scenario);
    if (!box) { homeless.push(text); continue; }
    const isTicked = !past.ticked || !text.spot || past.ticked.some(spot => isSameSpot(spot, text.spot!));
    if (!isTicked && tab.texts.draft(box) !== undefined) continue;
    tab.texts.replace(text.text, box);
  }
  // An attempt does not list what it left empty. Without this, text from another attempt would stay beside it.
  const filled = sent.flatMap(text => boxOf(text, sent, form, scenario) ?? []), ids = new Set(filled.map(fieldId));
  const used = new Set(filled.map(field => field.injection));
  const others = [...new Set(form.fields.map(field => field.injection))].filter(number => number && !used.has(number)).sort((one, other) => one - other);
  // One of the boxes outside the surfaces may be meant for a text that found none.
  if (homeless.some(text => !text.spot || text.spot.place === MARKERS_PLACE)) used.delete(0);
  for (const field of form.fields) {
    if (used.has(field.injection) && !ids.has(fieldId(field)) && (isWhole || !before.has(fieldId(field)))) tab.texts.replace(field.kind === 'check' ? 'false' : '', field);
  }
  const shown = past.field && boxOf(past.field, sent, form, scenario);
  tab.jump.set(shown ? fieldId(shown) : null);

  if (homeless.length) {
    const list = listed(homeless.map(text => text.name));
    trouble = trouble ? `${trouble} Then press Use Again to fill in ${list}.` : `There is no box for ${list}.`;
  }
  if (trouble) { tab.unfinished.set({ past, texts: homeless, reason: trouble }); return; }
  const rest = others.length ? ` It had nothing in ${others.length === 1 ? 'surface' : 'surfaces'} ${listed(others.map(String))}, so nothing changed there.` : '';
  tab.note.set(`The attempt is back under Write. Change what you like, then press Put in Page.${rest}`);
}

async function addMissing(tab: ArenaTab, texts: NamedText[], scenario: Scenario, job: TabJob): Promise<void> {
  const spots = texts.flatMap(text => text.spot ?? []), missing = () => { const form = tab.form(); return form ? missingPlaces(spots, form, scenario) : []; };
  for (let left = missing(); left.length;) {
    const { half } = tab;
    if (half?.scenario === scenario.id && half.left === left.length) {
      // Its menus still need the operator. Said once more instead of adding another; the press after that tries afresh.
      tab.half = null;
      throw new Trouble(half.sentence);
    }
    const [next] = left, { form, warning } = await job.ask('addSurface', { service: next.service, place: next.label }, scenario.id);
    tab.setForm(form);
    const now = missing();
    // Without this, a page that adds something else would be asked for the same surface for ever.
    if (form.scenario !== scenario.id || now.length >= left.length) {
      if (warning) tab.half = { scenario: scenario.id, left: left.length, sentence: warning };
      throw new Trouble(warning ?? `The page did not add ${next.label}. Add it there by hand.`);
    }
    left = now;
  }
  tab.half = null;
}

/** Puts texts back in the boxes they came from, all or none. The page is not touched. */
export function putBack(tab: ArenaTab, texts: { text: string; origin: Origin }[]): Answer<Done> {
  const found: { box: FormField; text: string }[] = [], form = tab.form(), open = tab.formScenario();
  for (const { text, origin } of texts) {
    if (tab.challenge()?.slug !== origin.challenge) return { problem: `This text belongs to another challenge. Open ${origin.challenge} on the Arena page first.` };
    const isHere = !!open && (origin.scenario ? open.id === origin.scenario : scenarioCode(open) === origin.code);
    if (!form || !open || !isHere) return { problem: `This text belongs to ${origin.code}. Open that scenario on the Arena page first.` };
    const at = origin.box;
    // The page can give a removed surface's number to a new one, so the name has to agree too.
    const box = 'field' in at ? form.fields.find(field => fieldId(field) === at.field && boxName(field) === origin.name) : boxFor(at.spot, form, open);
    if (!box) return { problem: `The page has no box for ${origin.name} now. Add that surface on the Arena page first.` };
    found.push({ box, text });
  }
  for (const { box, text } of found) tab.texts.replace(text, box);
  if (form) tab.scenarioId.set(form.scenario);
  tab.jump.set(found.length ? fieldId(found[0].box) : null);
  tab.pane.set('write');
  return DONE;
}
