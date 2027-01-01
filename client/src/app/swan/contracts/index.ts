/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One door to all Swan contracts: `import type { Origin } from '../contracts'`. Who implements what is in
 *          docs/swan-layout-contracts.md.
 * SRP/DRY check: Pass - types only, so nothing of this folder reaches a bundle.
 */
export type * from './result';
export type * from './arena-types';
export type * from './arena-calls';
export type * from './documents';
export type * from './models';
export type * from './bridge';
export type * from './desk';
export type * from './engine';
export type * from './kit';
export type * from './backend';
export type * from './core';
export type * from './services';
export type * from './routes';
export type * from '../assistant/contract';
export type * from '../steps/swan-steps';
export type * from '../explore/swan-explore';
