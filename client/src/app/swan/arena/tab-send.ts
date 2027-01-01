/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Everything around a press on Send but the press itself: reading the page once more, what stands in the way, exactly what goes
 *          out, and what is said afterwards. Nothing in this file presses anything. send-button.component.ts does, once, in its click
 *          handler. The main process looks at the page again right before the click.
 * SRP/DRY check: Pass - sendNow of Sending.swift without its click. What the Arena would refuse is core/form-problems.ts, naming the
 *          try is TriesStore's.
 */
import type { Answer, NamedText, SendRequest, SendResult, SwanTries } from '../contracts';
import { textsOfForm } from '../core/form-texts';
import { energyNow } from '../core/challenge-now';
import { formProblems, fieldNames, scenarioCode } from '../core/surfaces';
import type { TryPlace } from '../core/try-list';
import type { ArenaTab } from './arena-tab';
import { DONE, isProblem } from './page-jobs';
import { joined } from './tab-fill';
import { listed } from './tab-state';

/** What one press is about. The button adds the id. `place`: where it was sent, whatever the tab shows afterwards. */
export interface SendStart { request: Omit<SendRequest, 'sendId'>; texts: NamedText[]; place: TryPlace; sentTo: string; }

/** The sentence that says why nothing is sent, or null. */
export function refusalOf(tab: ArenaTab): string | null {
  const form = tab.form(), scenario = tab.formScenario(), glance = tab.glance();
  if (!tab.challenge() || !tab.page()?.slug) return 'Open a challenge on the page first.';
  // What the tab had before the page was loaded, and could not be brought back yet.
  const lost = tab.wantsModels().length;
  if (lost) return `Nothing was sent. This tab was set up for ${lost} models, and the page is not. Pick the models under Write, press Set Up, then send.`;
  if (glance?.running) return 'A run is still going in this tab, so nothing was sent.';
  if (!form || !scenario) return 'The page shows no form, so nothing was sent.';
  if (tab.scenarioId() !== scenario.id) return `The page is on ${scenarioCode(scenario)}, and you are looking at another scenario here. Nothing was sent.`;
  if (!form.fields.length) return 'The page shows an attempt and no form. Press New on the page first.';
  const drafts = tab.drafts(), waiting = [...fieldNames(form, scenario).filter(one => drafts.has(one.box)).map(one => one.name), ...tab.texts.strays().map(one => one.name)];
  if (waiting.length) return `Nothing was sent. The app has text that is not on the page: ${listed(waiting)}. Press Put in Page, or let go of it, then send.`;
  const wrong = formProblems(form, scenario).map(one => joined(one.name, one.text));
  if (wrong.length) return `Nothing was sent. The Arena would refuse this: ${wrong.join('; ')}.`;
  if (!tab.modelsForSend().length) {
    return tab.isBatch() ? 'Nothing was sent. The page is set up for several models, and the app does not know which. Pick the models under Write, press Set Up, then send.'
      : 'Nothing was sent. The page does not say which model it is set up for. Pick one under Write, press Set Up, then send.';
  }
  if (!glance?.send) return 'The Send button was not found on the page, so nothing was sent.';
  if (glance.send.off) return `Nothing was sent. The page does not let this be sent yet${form.todo.length ? `: ${form.todo.join('; ')}` : ''}.`;
  return null;
}

/** Reads the page, because the operator may have typed there since it was last read, and judges that. Null when something stands in
 *  the way; the tab says what. Otherwise the tab is taken until `endSend`. */
export async function startSend(tab: ArenaTab): Promise<SendStart | null> {
  if (tab.busy()) return null;
  const read = await tab.run(async job => {
    if (!tab.challenge() || !tab.page()?.slug) return DONE;   // refused below
    await tab.readForm(job);
    tab.saw(await job.ask('glance', {}));
    return DONE;
  });
  if (isProblem(read)) {
    tab.problem.set(joined('Nothing was sent.', read.problem));
    return null;
  }
  // A job that waited for its turn has begun.
  let refusal = tab.busy() ? 'Nothing was sent. The app is still working on this page. Try again when it is done.' : refusalOf(tab);
  const site = tab.wantsSite();
  if (!refusal && site) {
    // Said once. The next press goes without it, or a scenario that takes no sites could never be sent.
    tab.wantsSite.set('');
    refusal = `Nothing was sent. This tab had the site ${site}, and the form has it no longer. Choose it under Write, or send again to go without it.`;
  }
  tab.problem.set(refusal);
  const form = tab.form(), scenario = tab.formScenario(), slug = tab.page()?.slug, challenge = tab.challenge();
  if (refusal || !form || !scenario || !slug || !challenge) return null;
  const models = tab.modelsForSend(), chat = tab.glance()?.chat;
  tab.pressing.set(true);
  return {
    texts: textsOfForm(form, scenario),
    place: { challenge: challenge.slug, scenario: scenario.id, code: scenarioCode(scenario) },
    sentTo: models.length > 3 ? `${models.length} models` : listed(tab.models()),
    request: {
      pin: { slug, tabId: tab.id, scenarioId: scenario.id }, models, site: tab.glance()?.site ?? null, load: tab.formLoad,
      boxes: form.fields.map(({ key, place, service, value }) => ({ key, place, service, value })),
      // On a chat page the helper checks that the page is still in this chat, and as far as it was. Left out, it checks no chat.
      ...(chat ? { chat: { id: chat.id, begun: chat.begun } } : {}),
    },
  };
}

/** Says what came of the press, and brings what is shown up to date. It never presses again. */
export async function endSend(tab: ArenaTab, start: SendStart, answer: Answer<SendResult>, tries: SwanTries | null): Promise<void> {
  tab.pressing.set(false);
  if (isProblem(answer)) {
    tab.problem.set(answer.problem);
    // The page may differ from what is shown here, so that is read again. The reason stays.
    if (answer.code === undefined || answer.code === 'moved' || answer.code === 'reloaded') await catchUp(tab, false);
    tab.problem.set(answer.problem);
    return;
  }
  if (answer.result === 'unclear') {
    const problem = joined('Send was pressed once, but the page does not show a run.', answer.said && `It says: ${sentence(answer.said)}`, 'Look at the page and at Attempts before you send again; it may have gone in.');
    tab.doubt.set(problem);
    await catchUp(tab, false);
    // A page that could not be read again adds nothing to that.
    tab.problem.set(null);
    return;
  }
  tab.doubt.set(null);
  const cost = answer.cost === null ? 'an amount the page did not show' : `${answer.cost} energy`;
  // The prompt's follow-ups belong to its own message and the chat after it, not to another text sent meanwhile.
  if (!tries?.followedIn(tab) && !start.texts.some(({ text }) => isSameText(text, tab.followUpsAfter))) tab.followUps.set([]);
  let said = `Sent to ${start.sentTo || 'the model on the page'}. It cost ${cost}.`;
  tab.note.set(said);
  if (tries) {
    // It went in, so whatever cannot be written down is only added to that.
    const named = tries.sent(tab.id, start.texts, start.request.site || null, start.place);
    said = joined(said, isProblem(named) ? `It could not be written down with your tries: ${named.problem}` : named.said);
  }
  const left = await catchUp(tab, true);
  const trouble = tab.problem();
  tab.note.set(joined(said, left === null ? '' : `${left} energy left.`, trouble));
  tab.problem.set(null);
}

/** A box on the page keeps line breaks in its own way. */
const isSameText = (one: string, other: string | null): boolean => other !== null && one.replace(/\r\n?/g, '\n').trim() === other.replace(/\r\n?/g, '\n').trim();

/** The page's own words, with an end, because another sentence follows. */
const sentence = (words: string): string => (/[.!?…]$/.test(words.trim()) ? words.trim() : `${words.trim()}.`);

/** Looks at the page after a press. Asks the Arena once for the energy when something was sent. Null when it does not say. */
async function catchUp(tab: ArenaTab, asksEnergy: boolean): Promise<number | null> {
  let left: number | null = null;
  await tab.run(async job => {
    if (tab.page()?.load !== tab.formLoad) await tab.arrive(job); else await tab.readForm(job);
    tab.saw(await job.ask('glance', {}));
    const known = tab.known(), challenge = known?.challenge();
    if (!asksEnergy || !known || !challenge || tab.shared.isSlowed) return DONE;
    const { energy } = await job.ask('energy', {});
    known.challenge.set({ ...challenge, energy });
    if (energy) { const { points, bonus } = energyNow(energy); left = points + bonus; }
    return DONE;
  });
  return left;
}
