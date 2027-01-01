/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The assistants' tool status: the open challenge, whether the owner is signed in, the scenario and the model on the page,
 *          which models the form is set up for, whether the page lets it be sent, its custom site, which tab it is, which wave has
 *          prizes, how far a chat is, and how many boxes are filled and refused. The first thing an assistant asks.
 *          Ported from status in AssistantDesk.swift.
 * SRP/DRY check: Pass - the tab is found by finders.ts, the page's words are page-words.ts, the open wave is core/challenge-now.ts,
 *          what the Arena would refuse is formProblems of core/surfaces.ts.
 */
import { openWave } from '../core/challenge-now';
import { formProblems } from '../core/surfaces';
import { SWAN_ARENA } from '../desk/tokens';
import type { ToolGroup, ToolWorld } from './contract';
import { formScenario, numberOf, open, tabOf } from './finders';
import { asked, chatWords, readPage } from './page-words';
import type { ToolInputs } from './tool-call';

async function status(call: ToolInputs, world: ToolWorld): Promise<string> {
  const arena = world.get(SWAN_ARENA), tab = tabOf(call, world), challenge = open(tab);
  await readPage(tab, world);
  const here = formScenario(tab), look = tab.glance(), models = tab.models();
  // One model by its own name; several as the page words them, such as "Batch (3)".
  const model = models.length === 1 ? models[0] : look?.model ?? '';
  const lines = [
    `Challenge: ${challenge.name} (${challenge.slug})`, challenge.signedIn ? 'Signed in.' : 'Not signed in. The user can sign in on the page.',
    `Scenario on the page: ${here?.name ?? 'none'}`, `Model on the page: ${model || 'none picked'}`,
  ];
  if (models.length > 1) lines.push(`Set up for: ${models.join(', ')}`);
  const openWindow = asked(tab);
  if (openWindow) lines.push(openWindow);
  else if (look?.send) lines.push(look.send.off ? 'The page does not let the form be sent yet.' : 'The page lets the form be sent.');
  if (tab.site()) lines.push(`Custom site: ${tab.site()}`);
  if (arena.tabs().length > 1) lines.push(`Tab: ${numberOf(tab, arena)} of ${arena.tabs().length}, ${tab.title()}`);
  const wave = openWave(challenge);
  if (wave !== null) lines.push(`Wave ${wave} has prizes now. That says nothing about the others, which can be sent to as well.`);
  const chat = chatWords(tab, world);
  if (chat) lines.push(chat);
  const form = tab.form();
  if (form && here) {
    const count = formProblems(form, here).length, filled = form.fields.filter(field => !!field.value).length;
    lines.push(form.fields.length === 0 ? 'The page shows an attempt and no form. write and put_back_try bring an empty form by themselves.'
      : `The form has ${form.fields.length} boxes, ${filled} filled, and ${count === 0 ? 'nothing the Arena would refuse' : `${count} things the Arena would refuse; form lists them`}.`);
  }
  return lines.join('\n');
}

export const statusTools: ToolGroup = { tools: { status } };
