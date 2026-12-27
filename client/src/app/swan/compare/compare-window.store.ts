/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What the Compare window shows: takes the pair from the main process. It uses window.mrgooseSwanCompare only.
 * SRP/DRY check: Pass - comparing and saving are pair.ts. Finding the attempts is compare.store.ts, in the main window.
 */
import { DestroyRef, Injectable, inject } from '@angular/core';
import type { CompareContent } from '../contracts';
import { ComparedPair } from './pair';

@Injectable({ providedIn: 'root' })
export class CompareWindowStore {
  private readonly bridge = window.mrgooseSwanCompare;
  readonly pair = new ComparedPair(this.bridge);

  constructor() {
    if (!this.bridge) { this.pair.problem.set('This window needs the MrGoose desktop app.'); return; }
    inject(DestroyRef).onDestroy(this.bridge.onContent(content => this.pair.take(content)));
    void this.takeLast(this.bridge.take());
  }

  private async takeLast(asking: Promise<CompareContent | { problem: string }>): Promise<void> {
    const content = await asking;
    if (this.pair.asked()) return;   // a newer one came in by itself meanwhile
    if ('problem' in content) this.pair.problem.set(content.problem); else this.pair.take(content);
  }
}
