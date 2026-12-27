/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Which screens, sidebar parts and windows are built. Whoever finishes one replaces its comment line with its row and
 *          touches nothing else here (docs/swan-layout-contracts.md, section 3, points 5 to 8). What has no row is not
 *          listed, and its shortcut does nothing. When all rows are there the lead takes the `Partial` away.
 *          A row looks like this: arena: () => import('../arena/arena.screen').then(file => file.ArenaScreen),
 * SRP/DRY check: Pass - the route table and nothing else. Order, names and shortcuts are in desk/screens.ts.
 */
import type { ScreenLoaders, ShellPartLoaders, WindowLoaders } from '../contracts';

export const SCREEN_LOADERS: Partial<ScreenLoaders> = {
  // 4a arena
  // 4f dossier
  // 4f library
  // 4c transform
  // 4c mix
  // 4c tone
  // 4d scripts
  // 4e tape
  // 4d tags
  // 4g chat
  // 4g models
  // 4b results
  // 4f notes
  // 4g setUp
};

export const SHELL_PARTS: Partial<ShellPartLoaders> = {
  // 4g chatRows
  // 4g modelCard
  stuckBar: () => import('../desk/stuck-bar.component').then(file => file.StuckBarComponent),
};

export const WINDOW_LOADERS: Partial<WindowLoaders> = {
  // 4g compare
};
