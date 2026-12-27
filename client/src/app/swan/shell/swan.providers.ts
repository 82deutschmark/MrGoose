/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Joins the tokens of desk/tokens.ts to the classes behind them. Whoever finishes a class puts its import and its row
 *          here in place of the comment line (docs/swan-layout-contracts.md, section 3, points 5 to 8).
 *          A row looks like this: { provide: tokens.SWAN_PAST, useExisting: PastStore },
 * SRP/DRY check: Pass - wiring only. Stores never import this file; they inject the tokens.
 */
import { Injector, inject, type Provider, type Type } from '@angular/core';
import type { MrGooseSwanApi, TakerId, TextScreen } from '../contracts';
import { BackendClient } from '../core/backend-client';
import * as tokens from '../desk/tokens';
import { DeskService } from '../desk/desk.service';
import { EngineClient } from '../engine/engine-client';
import { DialogsService } from '../kit/dialogs.service';
import { ShellStore } from './shell.store';

/** The store of each screen that takes a text. */
export const TAKERS: Partial<Record<TakerId, Type<TextScreen>>> = {
  // 4c transform
  // 4c mix
  // 4c tone
  // 4d scripts
  // 4e tape
  // 4d tags
  // 4g chat
  // 4f notes
};

export const SWAN_PROVIDERS: Provider[] = [
  { provide: tokens.SWAN_BRIDGE, useFactory: bridge },
  { provide: tokens.SWAN_BACKEND, useExisting: BackendClient },
  { provide: tokens.SWAN_ENGINE, useExisting: EngineClient },
  { provide: tokens.SWAN_DIALOGS, useExisting: DialogsService },
  { provide: tokens.SWAN_SHELL, useExisting: ShellStore },
  { provide: tokens.SWAN_DESK, useExisting: DeskService },
  // 4a SWAN_ARENA
  // 4f SWAN_PAST
  // 4b SWAN_TRIES
  // 4b SWAN_SITES
  // 4f SWAN_DOSSIER
  // 4f SWAN_LIBRARY
  // 4e SWAN_MARKERS
  // 4g SWAN_COMPARE
  // 4g SWAN_MODELS
  // 4g SWAN_CHAT
  // 4c CODE_STEPS, from engine/own-names.ts: the small codes as steps of a chain
  { provide: tokens.SWAN_TAKER, useFactory: takers },
];

/** Exposed by electron/swan/preload.js, in the main window only. */
function bridge(): MrGooseSwanApi {
  if (!window.mrgooseSwan) throw new Error('The Swan Singer layout needs the MrGoose desktop app.');
  return window.mrgooseSwan;
}

function takers(): (screen: TakerId) => TextScreen {
  const injector = inject(Injector);
  return screen => {
    const store = TAKERS[screen];
    if (!store) throw new Error(`The screen "${screen}" is not registered.`);
    return injector.get(store);
  };
}
