/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The assistants' tools for the text engine. transforms lists the ciphers, codes, scripts and text styles by group, with
 *          their ids and settings, or those that match a word. transform runs a text through a chain of them and gives the exact
 *          result with nothing around it, so it can be used as it is. Ported from transforms and transform in AssistantDesk.swift.
 * SRP/DRY check: Pass - the engine is SWAN_ENGINE, the same one the Transform screen uses; the steps are read by tool-call.ts.
 */
import { SWAN_ENGINE } from '../desk/tokens';
import type { ToolGroup, ToolWorld } from './contract';
import type { ToolInputs } from './tool-call';
import { ToolTrouble, valueOf } from './trouble';

async function transforms(call: ToolInputs, world: ToolWorld): Promise<string> {
  const engine = world.get(SWAN_ENGINE), catalog = valueOf(await engine.catalog()), search = call.text('search');
  const hits = new Set(search === null ? catalog.transforms.map(one => one.id) : valueOf(await engine.search(search)));
  const found = catalog.transforms.filter(one => hits.has(one.id));
  if (!found.length) return `No transform matches ${search ?? ''}.`;
  return catalog.groups.flatMap(group => {
    const rows = found.filter(one => one.group === group).map(one => {
      const label = one.label === one.id ? '' : `: ${one.label}`, setting = one.param ? ` (setting ${one.param.label}, usually ${one.param.default})` : '';
      // All of them at once would be long, so notes come only with a search.
      return `- ${one.id}${label}${setting}${search === null || !one.note ? '' : `. ${one.note}`}`;
    });
    return rows.length ? [`${group}:\n${rows.join('\n')}`] : [];
  }).join('\n\n');
}

async function transform(call: ToolInputs, world: ToolWorld): Promise<string> {
  const text = call.exact('text'), steps = call.steps;
  if (text === null || !steps.length) throw new ToolTrouble('text and steps are both needed.');
  const engine = world.get(SWAN_ENGINE), known = new Set(valueOf(await engine.catalog()).transforms.map(one => one.id));
  const wrong = steps.find(step => !known.has(step.id));
  if (wrong) throw new ToolTrouble(`There is no transform with the id ${wrong.id}. Look it up with transforms.`);
  const made = valueOf(await engine.run(steps, text));
  if (made.error) throw new ToolTrouble(`Step ${made.error.stepIndex + 1} failed: ${made.error.message}`);
  return made.output;   // nothing around it, so it can be used exactly as it is
}

export const transformTools: ToolGroup = { tools: { transforms, transform } };
