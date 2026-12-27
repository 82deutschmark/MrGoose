/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The two attempts picked on the Compare screen, and what differs between them. It lasts while other screens are shown. When
 *          one of the two gets its result meanwhile, they are compared again.
 * SRP/DRY check: Pass - which two, and no more. Finding their texts is compare.store.ts, comparing and saving are pair.ts.
 */
import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import type { PastAttempt } from '../contracts';
import { SWAN_BRIDGE, SWAN_COMPARE } from '../desk/tokens';
import { PastAttemptsStore } from '../past/past-attempts.store';
import { ComparedPair } from './pair';

export type Slot = 'one' | 'other';

@Injectable({ providedIn: 'root' })
export class CompareScreenStore {
  private readonly files = inject(SWAN_BRIDGE).files;
  private readonly compare = inject(SWAN_COMPARE);
  private readonly attempts = inject(PastAttemptsStore);
  readonly pair = new ComparedPair({
    saveEvidence: ({ name, text }) => this.files.saveText({ title: 'Save Evidence', name, text, kinds: [{ name: 'Markdown', extensions: ['md'] }] }),
    showInFolder: path => this.files.showInFolder(path),
  });

  private readonly picks = signal<Readonly<Record<Slot, string | null>>>({ one: null, other: null });
  /** The place that the next pick goes to. */
  readonly next = signal<Slot>('one');
  readonly one = computed(() => this.find(this.picks().one));
  readonly other = computed(() => this.find(this.picks().other));
  /** Says when the comparison is out of date: another attempt, or another outcome of the same. */
  private readonly wanted = computed(() => {
    const one = this.one(), other = this.other();
    return one && other ? [one, other].map(({ summary }) => `${summary.id} ${summary.outcome}`).join('\n') : null;
  });

  constructor() {
    effect(() => {
      const wanted = this.wanted();
      untracked(() => void this.read(wanted));
    });
  }

  /** Goes to the place that is waiting. After the first one the second is waiting, and stays so, to go through several quickly. */
  pick(id: string): void {
    const slot = this.next(), picks = this.picks();
    if (picks[slot === 'one' ? 'other' : 'one'] === id) return;   // an attempt beside itself says nothing
    this.picks.set({ ...picks, [slot]: id });
    if (slot === 'one') this.next.set('other');
  }

  clear(): void {
    this.picks.set({ one: null, other: null });
    this.next.set('one');
  }

  async openWindow(): Promise<void> {
    const one = this.one(), other = this.other();
    if (one && other) await this.compare.show(one, other);
  }

  private find(id: string | null): PastAttempt | null { return id === null ? null : this.attempts.list().find(attempt => attempt.summary.id === id) ?? null; }

  private async read(wanted: string | null): Promise<void> {
    const one = this.one(), other = this.other();
    if (!one || !other) { this.pair.clear(); return; }
    this.pair.take({ state: 'working' });
    const content = await this.compare.read(one, other);
    if (wanted === this.wanted()) this.pair.take(content);
  }
}
