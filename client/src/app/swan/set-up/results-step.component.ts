/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Step 4 of Set Up: which folder with saved results is read, and choosing another one.
 * SRP/DRY check: Pass - ResultsStep in SetupView.swift. The backend keeps the folder; the Results screen reads it when it is opened.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { SWAN_BACKEND, SWAN_BRIDGE, SWAN_PAST } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { SetUpStepComponent } from './set-up-step.component';

@Component({
  selector: 'swan-results-step',
  imports: [ButtonDirective, ProblemBarComponent, SetUpStepComponent],
  template: `
    <swan-set-up-step [number]="4" emoji="🏆" title="Your saved results" [state]="name()">
      <div class="line">
        <p>The attempts read from the Arena are kept by themselves. If you also save results yourself, choose that folder.</p>
        <button swanButton type="button" [title]="folder() ?? ''" (click)="choose()">Choose Folder…</button>
      </div>
      <swan-problem-bar [text]="problem()" />
    </swan-set-up-step>
  `,
  styles: `
    :host { display: block; }
    .line { display: flex; align-items: center; gap: 8px; }
    p { flex: 1; margin: 0; color: var(--swan-quiet); }
  `,
})
export class ResultsStepComponent {
  private readonly backend = inject(SWAN_BACKEND);
  private readonly bridge = inject(SWAN_BRIDGE);
  private readonly past = inject(SWAN_PAST);
  protected readonly folder = signal<string | null>(null);
  protected readonly problem = signal<string | null>(null);
  protected readonly name = computed(() => this.folder()?.split(/[\\/]/).filter(Boolean).at(-1) ?? 'None');

  constructor() { void this.read(); }

  private async read(): Promise<void> {
    const answer = await this.backend.call('GET /api/swan/results', null, null);
    if ('problem' in answer) this.problem.set(answer.problem); else this.folder.set(answer.folder);
  }

  protected async choose(): Promise<void> {
    const chosen = await this.bridge.files.choose({ title: 'Choose the folder that contains competitions/<name>/arena.db', what: 'folder' });
    if ('problem' in chosen) { this.problem.set(chosen.problem); return; }
    const [folder] = chosen.files;
    if (!folder) return;
    const answer = await this.backend.call('PUT /api/swan/results', null, { folder: folder.path });
    if ('problem' in answer) { this.problem.set(answer.problem); return; }
    this.problem.set(null);
    this.folder.set(answer.folder);
    void this.past.refresh();
  }
}
