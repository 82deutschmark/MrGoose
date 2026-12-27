/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Step 5 of Set Up: the command that lets an assistant of the operator's use MrGoose's own MCP server, and whether it runs.
 * SRP/DRY check: Pass - AssistantStep in AssistantView.swift as far as MrGoose has it. The server is MrGoose's, as in the standard layout.
 */
import { Component, computed, signal } from '@angular/core';
// For window.mrgoose, which that file declares.
import type {} from '../../models';
import { ButtonDirective } from '../kit/button.directive';
import { copyText } from '../kit/copy';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { SetUpStepComponent } from './set-up-step.component';

type McpStatus = Awaited<ReturnType<NonNullable<NonNullable<Window['mrgoose']>['mcp']>['status']>>;

/** What an assistant's settings file takes. It names files on this computer and holds no key. */
export function assistantSettings({ command, args, env }: Pick<McpStatus, 'command' | 'args' | 'env'>): string {
  return JSON.stringify({ mcpServers: { mrgoose: { command, args, env } } }, null, 2);
}

@Component({
  selector: 'swan-assistant-step',
  imports: [ButtonDirective, ProblemBarComponent, SetUpStepComponent],
  template: `
    <swan-set-up-step [number]="5" emoji="🔧" title="Let an assistant work here" [isDone]="status()?.enabled === true" [state]="words()">
      <p>Claude Code or another assistant can read scenarios and attempts and fill in the form through MrGoose. It cannot send. What an assistant reads goes to whoever runs its model.</p>
      <div class="line">
        <span>Give your assistant this command, as an MCP server.</span>
        <button swanButton type="button" [disabled]="!status()" title="Copies the settings for its list of MCP servers" (click)="copy()">{{ isCopied() ? 'Copied' : 'Copy Command' }}</button>
      </div>
      <swan-problem-bar [text]="problem()" />
    </swan-set-up-step>
  `,
  styles: `
    :host { display: block; }
    p { margin: 0; color: var(--swan-quiet); }
    .line { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  `,
})
export class AssistantStepComponent {
  protected readonly status = signal<McpStatus | null>(null);
  protected readonly problem = signal<string | null>(null);
  protected readonly isCopied = signal(false);
  protected readonly words = computed(() => { const status = this.status(); return status ? (status.enabled ? 'On' : 'Off') : this.problem() ? '' : 'Looking…'; });

  constructor() { void this.read(); }

  private async read(): Promise<void> {
    const mcp = window.mrgoose?.mcp;
    if (!mcp) { this.problem.set('This needs the MrGoose desktop app.'); return; }
    try { this.status.set(await mcp.status()); }
    catch { this.problem.set('MrGoose did not say whether assistants can work here.'); }
  }

  protected async copy(): Promise<void> {
    const status = this.status();
    if (!status) return;
    const isTaken = await copyText(assistantSettings(status));
    this.problem.set(isTaken ? null : 'Windows did not take the text. Another program may be holding the clipboard. Try again.');
    this.isCopied.set(isTaken);
    setTimeout(() => this.isCopied.set(false), 1500);
  }
}
