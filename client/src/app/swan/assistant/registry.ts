/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Every group of tools the desk for assistants can run, one row for each file, and the way from a tool's name to what
 *          does it. A tool of mcp/swan-catalog.cjs that no group has is answered by the desk in plain words: it is not built in the
 *          Windows app yet. So a new group is one file and one row here, and nothing else changes.
 * SRP/DRY check: Pass - the list and the lookup. What a tool does is its own file; taking calls is desk.store.ts.
 */
import type { ToolGroup, ToolHandler } from './contract';
import { formTools } from './tools-form';
import { statusTools } from './tools-status';
import { tabsTools } from './tools-tabs';
import { transformTools } from './tools-transform';

/** In the order of the catalogue, as far as they are built. */
export const TOOL_GROUPS: readonly ToolGroup[] = [statusTools, formTools, transformTools, tabsTools];

/** Each tool's handler by its name. A name that two groups have keeps the first one, and the console says so. */
export function handlersOf(groups: readonly ToolGroup[]): ReadonlyMap<string, ToolHandler> {
  const found = new Map<string, ToolHandler>();
  for (const group of groups) {
    for (const [name, handler] of Object.entries(group.tools)) {
      if (found.has(name)) console.error(`Two groups of tools for assistants have one called ${name}. The first one is used.`);
      else found.set(name, handler);
    }
  }
  return found;
}
