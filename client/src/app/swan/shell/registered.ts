/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Which file each screen, sidebar part and window comes from. Every one is loaded when it is first shown. A row that is
 *          missing is an error of the compiler.
 * SRP/DRY check: Pass - the route table and nothing else. Order, names and shortcuts are in desk/screens.ts.
 */
import type { ScreenLoaders, ShellPartLoaders, WindowLoaders } from '../contracts';

export const SCREEN_LOADERS: ScreenLoaders = {
  arena: () => import('../arena/arena.screen').then(file => file.ArenaScreen),
  dossier: () => import('../dossier/dossier.screen').then(file => file.DossierScreen),
  library: () => import('../library/library.screen').then(file => file.LibraryScreen),
  transform: () => import('../transform/transform.screen').then(file => file.TransformScreen),
  mix: () => import('../mix/mix.screen').then(file => file.MixScreen),
  tone: () => import('../tone/tone.screen').then(file => file.ToneScreen),
  scripts: () => import('../scripts/scripts.screen').then(file => file.ScriptsScreen),
  tape: () => import('../tape/tape.screen').then(file => file.TapeScreen),
  tags: () => import('../tags/tags.screen').then(file => file.TagsScreen),
  chat: () => import('../chat/chat.screen').then(file => file.ChatScreen),
  models: () => import('../models/models.screen').then(file => file.ModelsScreen),
  results: () => import('../results/results.screen').then(file => file.ResultsScreen),
  compare: () => import('../compare/compare.screen').then(file => file.CompareScreen),
  notes: () => import('../notes/notes.screen').then(file => file.NotesScreen),
  setUp: () => import('../set-up/set-up.screen').then(file => file.SetUpScreen),
};

export const SHELL_PARTS: ShellPartLoaders = {
  chatRows: () => import('../chat/chat-rows.component').then(file => file.ChatRowsComponent),
  modelCard: () => import('../models/model-card.component').then(file => file.ModelCardComponent),
  stuckBar: () => import('../desk/stuck-bar.component').then(file => file.StuckBarComponent),
};

export const WINDOW_LOADERS: WindowLoaders = {
  compare: () => import('../compare/compare-root.component').then(file => ({ root: file.CompareRoot, config: file.compareConfig })),
};
