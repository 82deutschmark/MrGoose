/*
 * Author: Claude Opus 5.6
 * Date: 26-Dec-2026
 * PURPOSE: The row under every result on the Tools screens: copy it, send it to another tool, or keep it in the
 *          Prompt Library. Used as <mg-text-actions from="tone" [text]="output()" />.
 * SRP/DRY check: Pass - shared by all four screens; saving uses the existing prompts API.
 */
import { Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from '../api.service';
import { ToastService } from '../toast.service';
import { TOOLS, ToolId, ToolTextStore } from './tool-text.store';

@Component({
  selector: 'mg-text-actions',
  template: `
    <div class="row" style="gap:6px">
      <button class="btn primary" type="button" (click)="copy()" [disabled]="!text()">Copy</button>
      @for (tool of others(); track tool.path) {
        <button class="btn" type="button" (click)="send(tool.path)" [disabled]="!text()">To {{ tool.label }}</button>
      }
      <button class="btn" type="button" (click)="save()" [disabled]="!text() || saving()">Save to Prompts</button>
      <span class="muted" style="margin-left:auto;font-size:var(--fs-sm)">{{ length() }} characters</span>
    </div>
  `,
})
export class TextActionsComponent {
  private store = inject(ToolTextStore);
  private router = inject(Router);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  readonly from = input.required<ToolId>();
  readonly text = input('');
  readonly saving = signal(false);
  readonly others = computed(() => TOOLS.filter(t => t.path !== this.from()));
  /** Counted the way the Arena's limits usually are: UTF-16 units, as in a text box. */
  readonly length = computed(() => this.text().length.toLocaleString('en'));

  async copy() {
    try { await navigator.clipboard.writeText(this.text()); this.toast.ok('Copied'); }
    catch { this.toast.err('Could not copy. Select the text and copy it by hand.'); }
  }
  send(to: ToolId) { this.store.send(to, this.text()); void this.router.navigateByUrl('/' + to); }
  async save() {
    this.saving.set(true);
    const label = TOOLS.find(t => t.path === this.from())!.label;
    try { await this.api.addPrompt({ title: `${label} ${new Date().toLocaleString()}`, body: this.text(), tags: this.from() }); this.toast.ok('Saved to Prompts'); }
    catch { this.toast.err('Could not save. Is the local service running?'); }
    finally { this.saving.set(false); }
  }
}
