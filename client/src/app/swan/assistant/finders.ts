/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Which tab a tool for assistants means, and what is said of a tab in one line. An assistant works in tabs behind the
 *          owner's; only show_tab changes the one in front. Shared by the tool files, so that all of them find a tab the same way
 *          and refuse a wrong name in the same words. Ported from AssistantTabs.swift and the finders of AssistantDesk.swift.
 * SRP/DRY check: Pass - finding and naming only. A tab's state in words is stateOf and stateWords of arena/tab-state.ts, used
 *          here on what the contract gives of a tab. Not here yet, because the port lacks what they need: a scenario by its short
 *          code (find, place), a series that holds a tab, and tabs that close by themselves.
 */
import type { Challenge, Scenario, SwanArena, SwanArenaTab } from '../contracts';
import { isUnjudged, stateOf, stateWords } from '../arena/tab-state';
import { scenarioCode } from '../core/surfaces';
import { SWAN_ARENA } from '../desk/tokens';
import type { ToolWorld } from './contract';
import type { ToolInputs } from './tool-call';
import { ToolTrouble } from './trouble';

export function numberOf(tab: SwanArenaTab, arena: SwanArena): number { return Math.max(arena.tabs().indexOf(tab), 0) + 1; }

/** The scenario of the form on the page, or null when the page shows none. */
export function formScenario(tab: SwanArenaTab): Scenario | null {
  const at = tab.form()?.scenario;
  return tab.challenge()?.scenarios.find(one => one.id === at) ?? null;
}

/** The scenario the page is on, as far as it was looked at; before that, the one picked in the tab. */
function pageScenario(tab: SwanArenaTab): Scenario | null {
  const at = tab.glance()?.scenario;
  return (at ? tab.challenge()?.scenarios.find(one => one.id === at) : null) ?? formScenario(tab) ?? tab.scenario();
}

/** What a tab is called beside its scenario: the name it was given, or the code of the try it holds. "" when it has neither. */
export function nameOf(tab: SwanArenaTab): string {
  const title = tab.title(), scenario = pageScenario(tab);
  return title === 'New' || (scenario && title === scenarioCode(scenario)) ? '' : title;
}

/** The tab a call names, by number or name. null when it names none. */
export function named(call: ToolInputs, arena: SwanArena): SwanArenaTab | null {
  const all = arena.tabs(), number = call.number('tab');
  const name = call.text('tab') ?? (number === null ? null : String(number));
  if (name === null) return null;
  const same = all.filter(tab => nameOf(tab).toLowerCase() === name.toLowerCase());
  if (same.length === 1) return same[0];
  if (same.length > 1) throw new ToolTrouble(`More than one tab is called ${name}. Use its number: ${same.map(tab => numberOf(tab, arena)).join(', ')}.`);
  if (number !== null && all[number - 1]) return all[number - 1];
  throw new ToolTrouble(`There is no tab ${name}. There ${all.length === 1 ? 'is 1' : `are ${all.length}`}; tabs lists them.`);
}

/** The tab a call is about: the one it names, else the one in front. The call works there from now on. */
export function tabOf(call: ToolInputs, world: ToolWorld): SwanArenaTab {
  const arena = world.get(SWAN_ARENA), found = named(call, arena) ?? arena.front();
  world.touch(found);
  return found;
}

/** The challenge a tab is at, or the reason there is none. */
export function open(tab: SwanArenaTab): Challenge {
  const challenge = tab.challenge();
  if (!challenge) throw new ToolTrouble('No challenge is open. new_tab with challenge opens one, and worlds lists them.');
  return challenge;
}

/**
 * Looks at a tab's page now, for what is said of it: whether a run is going, its model, its site, whether it can be sent.
 * A page that is busy or not open is passed over.
 */
export async function lookNow(tab: SwanArenaTab): Promise<void> {
  await tab.look();
}

/** One line about a tab: number, name, scenario, model, how it is doing, who is working in it, and whether it is in front. */
export function lineOf(tab: SwanArenaTab, world: ToolWorld): string {
  const arena = world.get(SWAN_ARENA), scenario = pageScenario(tab), models = tab.models(), working = world.worker(tab, true);
  const parts = [
    nameOf(tab), scenario ? scenarioCode(scenario) : 'no scenario', models.length ? models.join(', ') : 'no model known',
    tab.glance() ? howItIs(tab, scenario) : `${howItIs(tab, scenario)}, page not open yet`, working ? `${working} is working in it` : '',
  ];
  return `${numberOf(tab, arena)}. ${parts.filter(Boolean).join(' | ')}${arena.front() === tab ? ' | in front' : ''}`;
}

/** Empty, filled in, running, and so on, from what the contract gives of a tab. */
function howItIs(tab: SwanArenaTab, scenario: Scenario | null): string {
  const form = tab.form(), glance = tab.glance();
  const typed = (form?.fields ?? []).some(field => field.kind === null && !!field.value);
  return stateWords(stateOf({
    running: glance?.running === true, hasDrafts: tab.drafts().size > 0, showsAttempt: glance?.attempt ?? form?.fields.length === 0,
    holdsText: glance ? glance.filled || (glance.folded && typed) : typed, title: scenario?.name ?? '', models: tab.models(), attempts: tab.attempts(), judged: null,
    unjudged: isUnjudged(glance),
  }), glance);
}
