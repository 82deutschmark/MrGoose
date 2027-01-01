/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The token under which the seal is given to the desk for assistants. The desk asks for it at each call and takes every
 *          call in and every answer out through it. Nothing provides it yet: the seal is built after core/seal.ts, in a later
 *          wave, and gets one row in shell/swan.providers.ts then.
 * SRP/DRY check: Pass - the token only. What the seal has to offer is AssistantFence in contract.ts; the desk is desk.store.ts.
 */
import { InjectionToken } from '@angular/core';
import type { AssistantFence } from './contract';

export const ASSISTANT_FENCE = new InjectionToken<AssistantFence>('ASSISTANT_FENCE');
