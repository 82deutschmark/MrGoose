/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What the Compare window shows: takes the pair from the main process, compares it, and saves it as evidence where the operator
 *          says. It uses window.mrgooseSwanCompare only.
 * SRP/DRY check: Pass - the window's half of CompareModel.swift. Finding the attempts is compare.store.ts, in the main window.
 */
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import type { CompareContent } from '../contracts';
import { compareAttempts, type Comparison } from './comparison';
import { evidenceFile, evidenceName } from './evidence';

@Injectable({ providedIn: 'root' })
export class CompareWindowStore {
  private readonly bridge = window.mrgooseSwanCompare;
  readonly comparison = signal<Comparison | null>(null);
  readonly working = signal(false);
  readonly problem = signal<string | null>(null);
  /** What the last save came to. */
  readonly saved = signal<{ path: string; checksum: string } | null>(null);
  readonly savedName = computed(() => this.saved()?.path.split(/[\\/]/).at(-1) ?? '');
  /** Goes up with each content, so two other attempts start at the top and nothing of the last ones is kept. */
  readonly asked = signal(0);

  constructor() {
    if (!this.bridge) { this.problem.set('This window needs the MrGoose desktop app.'); return; }
    inject(DestroyRef).onDestroy(this.bridge.onContent(content => this.take(content)));
    void this.takeLast(this.bridge.take());
  }

  private async takeLast(asking: Promise<CompareContent | { problem: string }>): Promise<void> {
    const content = await asking;
    if (this.asked()) return;   // a newer one came in by itself meanwhile
    if ('problem' in content) this.problem.set(content.problem); else this.take(content);
  }

  private take(content: CompareContent): void {
    this.asked.update(count => count + 1);
    this.comparison.set(null);
    this.saved.set(null);
    this.problem.set(content.state === 'failed' ? content.sentence : null);
    this.working.set(content.state !== 'failed');
    if (content.state !== 'pair') return;
    const mine = this.asked();
    // Long texts take a moment, so the window is drawn first.
    setTimeout(() => {
      if (mine !== this.asked()) return;
      try { this.comparison.set(compareAttempts(content.first, content.second)); }
      catch (error) {
        console.error(error);
        this.problem.set('These two attempts could not be compared.');
      }
      this.working.set(false);
    }, 30);
  }

  async save(): Promise<void> {
    const comparison = this.comparison(), mine = this.asked(), now = new Date();
    if (!comparison || !this.bridge) return;
    const { text, checksum } = await evidenceFile(comparison, now);
    const answer = await this.bridge.saveEvidence({ name: evidenceName(comparison, now), text });
    if (mine !== this.asked()) return;
    if ('problem' in answer) {
      this.saved.set(null);
      this.problem.set(`The evidence could not be saved: ${answer.problem}`);
    } else if (answer.path !== null) {
      this.saved.set({ path: answer.path, checksum });
      this.problem.set(null);
    }
  }

  async showSaved(): Promise<void> {
    const saved = this.saved(), answer = saved && await this.bridge?.showInFolder(saved.path);
    if (answer && 'problem' in answer) this.problem.set(answer.problem);
  }
}
