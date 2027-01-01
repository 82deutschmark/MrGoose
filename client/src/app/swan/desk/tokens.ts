/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The injection tokens every Swan screen reaches the shared services and the other screens' stores through.
 *          shell/swan.providers.ts joins them to the classes. Names and types are those of SwanTokens (contracts/services.ts).
 * SRP/DRY check: Pass - tokens only, no code and no import of any store, so no two folders import each other.
 */
import { InjectionToken } from '@angular/core';
import type { SwanTokens } from '../contracts';

const token = <Name extends keyof SwanTokens>(name: Name) => new InjectionToken<SwanTokens[Name]>(name);

export const SWAN_BRIDGE = token('SWAN_BRIDGE');
export const SWAN_BACKEND = token('SWAN_BACKEND');
export const SWAN_ENGINE = token('SWAN_ENGINE');
export const SWAN_DIALOGS = token('SWAN_DIALOGS');
export const SWAN_SHELL = token('SWAN_SHELL');
export const SWAN_DESK = token('SWAN_DESK');
export const SWAN_ARENA = token('SWAN_ARENA');
export const SWAN_PAST = token('SWAN_PAST');
export const SWAN_TRIES = token('SWAN_TRIES');
export const SWAN_SITES = token('SWAN_SITES');
export const SWAN_DOSSIER = token('SWAN_DOSSIER');
export const SWAN_LIBRARY = token('SWAN_LIBRARY');
export const SWAN_MARKERS = token('SWAN_MARKERS');
export const SWAN_COMPARE = token('SWAN_COMPARE');
export const SWAN_MODELS = token('SWAN_MODELS');
export const SWAN_CHAT = token('SWAN_CHAT');
export const SWAN_TRANSFORM = token('SWAN_TRANSFORM');
export const SWAN_TAKER = token('SWAN_TAKER');
/** The desk for assistants, added 31-Dec-2026. SwanAssistants is in assistant/contract.ts. */
export const SWAN_ASSISTANTS = token('SWAN_ASSISTANTS');
/** The steps of a run, added 31-Dec-2026. SwanSteps is in steps/swan-steps.ts. */
export const SWAN_STEPS = token('SWAN_STEPS');
/** Looking around in a scenario's world, added 31-Dec-2026: the live copies, and what was found in them. SwanExplore and SwanExplored are in
 *  explore/swan-explore.ts. */
export const SWAN_EXPLORE = token('SWAN_EXPLORE');
export const SWAN_EXPLORED = token('SWAN_EXPLORED');
