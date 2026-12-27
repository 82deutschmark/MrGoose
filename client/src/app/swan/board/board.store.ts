/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The names Transform and Mix share: reads the engine's list once, builds the board from it, finds names by words, and keeps
 *          how big the names are. A start that failed is made again the next time a screen opens.
 * SRP/DRY check: Pass - the names only, the part of TransformModel.swift that Mix borrows. What a click does is each screen's store.
 */
import { Injectable, computed, inject, signal } from '@angular/core';
import type { ChainStep, EngineCatalog } from '../contracts';
import { SWAN_ENGINE } from '../desk/tokens';
import { kept } from '../kit/kept';
import type { SizeChoice } from './board-layout';
import { type BoardGroup, type BoardName, boardGroups, ownNamesWith } from './board-names';

const STILL_LOADING = 'The transforms are still loading. Try again in a moment.';

@Injectable({ providedIn: 'root' })
export class BoardStore {
  private readonly engine = inject(SWAN_ENGINE);
  private readonly list = signal<EngineCatalog | null>(null);
  private readonly shown = signal<BoardGroup[]>([]);
  private readonly failed = signal<string | null>(null);
  private starting: Promise<void> | null = null;

  readonly catalog = this.list.asReadonly();
  readonly groups = this.shown.asReadonly();
  readonly problem = this.failed.asReadonly();
  readonly isReady = computed(() => this.list() !== null);
  /** Every name, by its id. */
  readonly names = computed(() => new Map(this.shown().flatMap(group => group.names).map((name): [string, BoardName] => [name.id, name])));
  private readonly homes = computed(() => new Map(this.shown().flatMap(group => group.names.map((name): [string, string] => [name.id, group.id]))));
  readonly size = kept<SizeChoice>('transform.names', 'automatic');

  start(): Promise<void> {
    if (this.isReady()) return Promise.resolve();
    return this.starting ??= this.load().finally(() => { this.starting = null; });
  }

  private async load(): Promise<void> {
    const catalog = await this.engine.catalog();
    const groups = 'problem' in catalog ? catalog : await boardGroups(catalog, this.engine);
    if ('problem' in catalog || 'problem' in groups) { this.failed.set('problem' in groups ? groups.problem : null); return; }
    this.failed.set(null);
    this.shown.set(groups);
    this.list.set(catalog);
  }

  /** Why nothing can run yet. */
  get reason(): string { return this.failed() ?? STILL_LOADING; }

  isKnown(steps: readonly ChainStep[]): boolean { return !this.isReady() || steps.every(step => this.names().has(step.id)); }
  labelOf(step: ChainStep): string { return this.names().get(step.id)?.label ?? step.id; }
  /** The engine's name of its group, for the emoji. */
  groupOf(step: ChainStep | undefined): string { return (step && this.homes().get(step.id)) ?? ''; }

  /** Every name that fits these words. Null when the engine did not answer, or was not asked to the end. */
  async find(asked: string, signal: AbortSignal): Promise<ReadonlySet<string> | null> {
    const found = await this.engine.search(asked, signal);
    return 'problem' in found || signal.aborted ? null : new Set([...found, ...ownNamesWith(asked, this.shown())]);
  }
}
