/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: OpenCode on the Models screen, under Claude Code: its version, its models with the three roles, how many are left out because they
 *          could cost money, and a button that starts it. The list is long, so it is folded until it is asked for; a picked model always shows.
 * SRP/DRY check: Pass - looks only. The state is opencode-state.store.ts, the columns model-lines.css.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { ModelsStore } from './models.store';
import { OpenCodeStateStore } from './opencode-state.store';
import { RoleButtonComponent } from './role-button.component';
import { isSameModel, modelId } from './roles';
import { SpinnerComponent } from './spinner.component';

@Component({
  selector: 'swan-opencode-panel',
  imports: [ButtonDirective, PaneHeaderComponent, RoleButtonComponent, SpinnerComponent],
  template: `
    <swan-pane-header [emoji]="emoji" title="OpenCode" [detail]="version()">
      @if (canStart()) { <button swanButton type="button" [disabled]="openCode.starting()" (click)="openCode.start()">{{ openCode.starting() ? 'Starting…' : 'Start OpenCode' }}</button> }
      @if (openCode.all().length) { <button swanButton type="button" [attr.aria-expanded]="isOpen()" (click)="isOpen.set(!isOpen())">{{ isOpen() ? 'Hide Models' : 'Show ' + openCode.all().length + ' Models' }}</button> }
    </swan-pane-header>
    @if (openCode.problem(); as problem) { <p>{{ problem }}</p> }
    @switch (openCode.state()?.state) {
      @case (undefined) { @if (!openCode.problem()) { <p><swan-spinner label="Checking" /></p> } }
      @case ('off') { <p>{{ canStart() ? 'OpenCode is not running.' : 'OpenCode is not running, or not installed. Open it, then press Refresh.' }}</p> }
      @case ('ready') {
        @for (one of shown(); track one.id) {
          <div class="line">
            <span class="dot none" aria-hidden="true"></span>
            <span class="name" [title]="one.choice.name">{{ one.choice.name }}</span>
            <span class="detail" [title]="one.detail">{{ one.detail }}</span>
            <span class="state"></span><span class="load"></span>
            <swan-role-button class="main" role="main" [choice]="one.choice" />
            <swan-role-button class="fallback" role="fallback" [choice]="one.choice" />
            <swan-role-button class="translator" role="translator" [choice]="one.choice" />
          </div>
        }
        @if (!openCode.all().length) { <p>OpenCode has no model of your plan, for free or on your own machines.</p> }
        @if (leftOut(); as count) { <p>{{ count === 1 ? '1 more model is' : count + ' more models are' }} left out, because asking {{ count === 1 ? 'it' : 'them' }} could cost money for each word.</p> }
        @if (models.translator()?.route?.kind === 'openCode') { <p>As the translator, a model of OpenCode answers at its own settings, because OpenCode takes no temperature.</p> }
      }
    }
  `,
  styleUrls: ['./model-lines.css', './panel.css'],
})
export class OpenCodePanelComponent {
  protected readonly openCode = inject(OpenCodeStateStore);
  protected readonly models = inject(ModelsStore);
  protected readonly emoji = EMOJI.openCode;
  protected readonly isOpen = signal(false);

  protected readonly version = computed(() => { const now = this.openCode.state(); return now?.state === 'ready' ? now.version : ''; });
  protected readonly leftOut = computed(() => { const now = this.openCode.state(); return now?.state === 'ready' ? now.leftOut : 0; });
  protected readonly canStart = computed(() => { const now = this.openCode.state(); return now?.state === 'off' && now.canStart; });
  protected readonly shown = computed(() => {
    const picked = [this.models.main(), this.models.fallback(), this.models.translator()];
    return this.openCode.all().filter(({ choice }) => this.isOpen() || picked.some(one => isSameModel(one, choice))).map(one => ({ ...one, id: modelId(one.choice) }));
  });
}
