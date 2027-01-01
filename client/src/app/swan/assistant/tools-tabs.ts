/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The assistants' tools for the tabs that hold one try each, as far as the tabs of this app can serve them now: tabs
 *          lists them, and show_tab brings one to the front for the owner. An assistant works in tabs behind the owner's, and only
 *          show_tab changes the one in front. Ported from AssistantTabs.swift.
 *          Not here yet: new_tab, copy_tab and close_tab, and in a tab's line what is kept of its form, its series, who opened
 *          it and which tabs closed by themselves. Those need more of the tabs than SwanArena gives today.
 * SRP/DRY check: Pass - which tab is meant and what is said of one is finders.ts; the tabs themselves are SWAN_ARENA.
 */
import { SWAN_ARENA, SWAN_DESK } from '../desk/tokens';
import type { ToolGroup, ToolWorld } from './contract';
import { lineOf, lookNow, named } from './finders';
import type { ToolInputs } from './tool-call';
import { ToolTrouble } from './trouble';

async function tabs(_call: ToolInputs, world: ToolWorld): Promise<string> {
  const all = world.get(SWAN_ARENA).tabs();
  // One after the other, as the one Chrome has one worker.
  for (const tab of all) await lookNow(tab);
  return all.map(tab => lineOf(tab, world)).join('\n');
}

async function showTab(call: ToolInputs, world: ToolWorld): Promise<string> {
  const arena = world.get(SWAN_ARENA), desk = world.get(SWAN_DESK), tab = named(call, arena);
  if (!tab) throw new ToolTrouble('Say which tab, by number or name.');
  // Chat has the page beside it, so it stays; from any other screen the Arena shows.
  if (desk.screen() !== 'chat') desk.show('arena');
  arena.toFront(tab.id);
  return `In front: ${lineOf(tab, world)}`;
}

export const tabsTools: ToolGroup = { tools: { tabs, show_tab: showTab } };
