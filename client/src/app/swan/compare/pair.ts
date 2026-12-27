/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Two attempts next to each other, as the Compare window and the Compare screen both show them: compares a pair, and saves it as
 *          evidence where the operator says. Who made it says how a file is saved and shown, so it knows neither window's bridge.
 * SRP/DRY check: Pass - the window's half of CompareModel.swift. Which two are compared is its owner's business.
 */
import { computed, signal } from '@angular/core';
import type { CompareContent, CompareWindowApi } from '../contracts';
import { compareAttempts, type Comparison } from './comparison';
import { evidenceFile, evidenceName } from './evidence';

export class ComparedPair {
  readonly comparison = signal<Comparison | null>(null);
  readonly working = signal(false);
  readonly problem = signal<string | null>(null);
  /** What the last save came to. */
  readonly saved = signal<{ path: string; checksum: string } | null>(null);
  readonly savedName = computed(() => this.saved()?.path.split(/[\\/]/).at(-1) ?? '');
  /** Goes up with each content, so two other attempts start at the top and nothing of the last ones is kept. */
  readonly asked = signal(0);

  constructor(private readonly files: Pick<CompareWindowApi, 'saveEvidence' | 'showInFolder'> | undefined) {}

  take(content: CompareContent): void {
    this.clear();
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

  /** Nothing to compare any more. */
  clear(): void {
    this.asked.update(count => count + 1);
    this.comparison.set(null);
    this.saved.set(null);
    this.problem.set(null);
    this.working.set(false);
  }

  async save(): Promise<void> {
    const comparison = this.comparison(), mine = this.asked(), now = new Date();
    if (!comparison || !this.files) return;
    const { text, checksum } = await evidenceFile(comparison, now);
    const answer = await this.files.saveEvidence({ name: evidenceName(comparison, now), text });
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
    const saved = this.saved(), answer = saved && await this.files?.showInFolder(saved.path);
    if (answer && 'problem' in answer) this.problem.set(answer.problem);
  }
}
