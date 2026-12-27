/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Claude Code on the Models screen, first in the list: its version, its models with the three roles, or why none is offered and
 *          the way to change that. Swan Singer names Claude only in Chat's list; here its models can have the roles as well.
 * SRP/DRY check: Pass - looks only. The state is claude-state.store.ts, the columns model-lines.css.
 */
import { Component, computed, inject } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { ClaudeStateStore } from './claude-state.store';
import { ModelsStore } from './models.store';
import { RoleButtonComponent } from './role-button.component';
import { SpinnerComponent } from './spinner.component';

@Component({
  selector: 'swan-claude-panel',
  imports: [ButtonDirective, PaneHeaderComponent, RoleButtonComponent, SpinnerComponent],
  template: `
    <swan-pane-header emoji="🎻" title="Claude Code" [detail]="version()">
      @switch (claude.state()?.state) {
        @case ('not-installed') { <button swanButton type="button" (click)="claude.setUp('install')">Install…</button> }
        @case ('signed-out') { <button swanButton type="button" (click)="claude.setUp('signin')">Sign In…</button> }
        @case ('other-sign-in') { <button swanButton type="button" (click)="claude.setUp('signin')">Sign In…</button> }
      }
    </swan-pane-header>
    @if (claude.problem(); as problem) { <p>{{ problem }}</p> }
    @switch (claude.state()?.state) {
      @case (undefined) { @if (!claude.problem()) { <p><swan-spinner label="Checking" /></p> } }
      @case ('not-installed') { <p>Claude Code is not installed.</p> }
      @case ('signed-out') { <p>You are not signed in to Claude Code.</p> }
      @case ('other-sign-in') { <p>Claude Code is signed in, but not with a subscription this app knows, so asking it could cost money. No model of it is offered.</p> }
      @case ('ready') {
        @for (choice of claude.choices(); track choice.model) {
          <div class="line">
            <span class="dot none" aria-hidden="true"></span>
            <span class="name" [title]="choice.name">{{ choice.name }}</span>
            <span class="detail" title="Through your Claude sign-in">Through your Claude sign-in</span>
            <span class="state"></span><span class="load"></span>
            <swan-role-button class="main" role="main" [choice]="choice" />
            <swan-role-button class="fallback" role="fallback" [choice]="choice" />
            <swan-role-button class="translator" role="translator" [choice]="choice" />
          </div>
        }
        @if (models.translator()?.route?.kind === 'claude') { <p>As the translator, Claude answers at its own settings, because Claude Code takes no temperature.</p> }
      }
    }
  `,
  styleUrls: ['./model-lines.css', './panel.css'],
})
export class ClaudePanelComponent {
  protected readonly claude = inject(ClaudeStateStore);
  protected readonly models = inject(ModelsStore);
  protected readonly version = computed(() => { const now = this.claude.state(); return now && 'version' in now ? now.version : ''; });
}
