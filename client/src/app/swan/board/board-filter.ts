/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The filter box over a board: the words typed, and the names they find. A newer search stops the one before, and Return
 *          can wait for the last one. Transform and Mix each have one.
 * SRP/DRY check: Pass - find() and pickFirstMatch() of TransformModel.swift and MixModel.swift, once. Finding is board.store.ts.
 */
import { signal } from '@angular/core';
import type { BoardStore } from './board.store';

export class BoardFilter {
  private readonly typed = signal('');
  private readonly found = signal<ReadonlySet<string> | null>(null);
  private asking: AbortController | null = null;
  private finding: Promise<void> = Promise.resolve();

  readonly query = this.typed.asReadonly();
  /** Null while the box is empty. */
  readonly matches = this.found.asReadonly();

  constructor(private readonly board: Pick<BoardStore, 'find' | 'isReady'>) {}

  set(query: string): void {
    this.typed.set(query);
    this.search();
  }

  /** Also called once the names are there, for words typed before that. */
  search(): void {
    if (!this.board.isReady()) return;
    this.asking?.abort();
    const asked = this.typed().trim();
    if (!asked) { this.found.set(null); return; }
    const asking = this.asking = new AbortController();
    this.finding = this.board.find(asked, asking.signal).then(found => {
      if (found && !asking.signal.aborted) this.found.set(found);
    });
  }

  misses(id: string): boolean { return this.found()?.has(id) === false; }

  /** For Return. False when the box is empty, or when the words changed while the search was catching up. */
  async isSettled(): Promise<boolean> {
    const asked = this.typed();
    if (!asked.trim()) return false;
    await this.finding;
    return this.typed() === asked;
  }
}
