/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Joins the tokens of desk/tokens.ts to the classes behind them, and each screen that takes a text to its store.
 * SRP/DRY check: Pass - wiring only. Stores never import this file; they inject the tokens.
 */
import { Injector, inject, type Provider, type Type } from '@angular/core';
import type { MrGooseSwanApi, TakerId, TextScreen } from '../contracts';
import { ArenaTabsStore } from '../arena/arena-tabs.store';
import { AssistantDeskStore } from '../assistant/desk.store';
import { BackendClient } from '../core/backend-client';
import * as tokens from '../desk/tokens';
import { DeskService } from '../desk/desk.service';
import { EngineClient } from '../engine/engine-client';
import { CODE_STEPS } from '../engine/own-names';
import { DialogsService } from '../kit/dialogs.service';
import { MixStore } from '../mix/mix.store';
import { SCAN_CODE_STEPS } from '../board/scan-codes';
import { ScriptsStore } from '../scripts/scripts.store';
import { ToneStore } from '../tone/tone.store';
import { TransformStore } from '../transform/transform.store';
import { TagsStore } from '../tags/tags.store';
import { MarkerStore } from '../markers/marker.store';
import { TapeStore } from '../tape/tape.store';
import { SitesStore } from '../sites/sites.store';
import { TriesStore } from '../tries/tries.store';
import { DossierStore } from '../dossier/dossier.store';
import { LibraryStore } from '../library/library.store';
import { NotesStore } from '../notes/notes.store';
import { PastStore } from '../past/past.store';
import { ChatStore } from '../chat/chat.store';
import { CompareStore } from '../compare/compare.store';
import { ModelsStore } from '../models/models.store';
import { ShellStore } from './shell.store';
import { StepsStore } from '../steps/steps.store';
import { ExploreStore } from '../explore/explore.store';
import { ExploredStore } from '../explore/explored.store';

/** The store of each screen that takes a text. */
export const TAKERS: Record<TakerId, Type<TextScreen>> = {
  transform: TransformStore,
  mix: MixStore,
  tone: ToneStore,
  scripts: ScriptsStore,
  tape: TapeStore,
  tags: TagsStore,
  chat: ChatStore,
  notes: NotesStore,
};

export const SWAN_PROVIDERS: Provider[] = [
  { provide: tokens.SWAN_BRIDGE, useFactory: bridge },
  { provide: tokens.SWAN_BACKEND, useExisting: BackendClient },
  { provide: tokens.SWAN_ENGINE, useExisting: EngineClient },
  { provide: tokens.SWAN_DIALOGS, useExisting: DialogsService },
  { provide: tokens.SWAN_SHELL, useExisting: ShellStore },
  { provide: tokens.SWAN_DESK, useExisting: DeskService },
  { provide: tokens.SWAN_ARENA, useExisting: ArenaTabsStore },
  { provide: tokens.SWAN_PAST, useExisting: PastStore },
  { provide: tokens.SWAN_TRIES, useExisting: TriesStore },
  { provide: tokens.SWAN_SITES, useExisting: SitesStore },
  { provide: tokens.SWAN_DOSSIER, useExisting: DossierStore },
  { provide: tokens.SWAN_LIBRARY, useExisting: LibraryStore },
  { provide: tokens.SWAN_MARKERS, useExisting: MarkerStore },
  { provide: tokens.SWAN_COMPARE, useExisting: CompareStore },
  { provide: tokens.SWAN_MODELS, useExisting: ModelsStore },
  { provide: tokens.SWAN_CHAT, useExisting: ChatStore },
  { provide: tokens.SWAN_TRANSFORM, useExisting: TransformStore },
  { provide: tokens.SWAN_ASSISTANTS, useExisting: AssistantDeskStore },
  { provide: tokens.SWAN_STEPS, useExisting: StepsStore },
  { provide: tokens.SWAN_EXPLORE, useExisting: ExploreStore },
  { provide: tokens.SWAN_EXPLORED, useExisting: ExploredStore },
  { provide: CODE_STEPS, useValue: SCAN_CODE_STEPS },
  { provide: tokens.SWAN_TAKER, useFactory: takers },
];

/** Exposed by electron/swan/preload.js, in the main window only. */
function bridge(): MrGooseSwanApi {
  if (!window.mrgooseSwan) throw new Error('The Swan Singer layout needs the MrGoose desktop app.');
  return window.mrgooseSwan;
}

function takers(): (screen: TakerId) => TextScreen {
  const injector = inject(Injector);
  return screen => injector.get(TAKERS[screen]);
}
