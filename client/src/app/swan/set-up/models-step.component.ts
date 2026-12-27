/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Step 2 of Set Up: Claude Code, OpenCode and the operator's own servers, each with how it stands and the one thing that helps.
 * SRP/DRY check: Pass - ModelsStep and ServerLine in SetupView.swift, with the lines of Claude Code and OpenCode above them. States and starting are models/.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { SWAN_BRIDGE, SWAN_DESK, SWAN_SHELL } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { NameLabelComponent } from '../kit/name-label.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { ClaudeStateStore, claudeWords } from '../models/claude-state.store';
import { ModelsStore } from '../models/models.store';
import { OpenCodeStateStore, openCodeWords } from '../models/opencode-state.store';
import { ServersStore, type SeenState } from '../models/servers.store';
import { SetUpStepComponent } from './set-up-step.component';

const MOST = 5, GET_STUDIO = 'https://lmstudio.ai';

export function serverWords(state: SeenState, isHere: boolean): string {
  switch (state.state) {
    case 'checking': return 'Checking…';
    case 'off': return !isHere ? 'Not answering' : state.canStart ? 'Off' : 'Not installed';
    case 'refused': return state.wantsKey ? 'Wants a key' : 'Answers with an error';
    case 'on': return !state.models.length ? 'No models' : state.models.length === 1 ? '1 model' : `${state.models.length} models`;
  }
}

@Component({
  selector: 'swan-models-step',
  imports: [ButtonDirective, NameLabelComponent, ProblemBarComponent, SetUpStepComponent],
  template: `
    <swan-set-up-step [number]="2" emoji="🧠" title="Connect your models" [isDone]="models.choices().length > 0">
      <p>Chat, the model under the Arena's boxes and Translate use your own Claude Code sign-in, your OpenCode or models on your own machines. LM Studio on this computer is the easiest start.</p>
      <div class="line">
        <swan-name-label emoji="🎻" text="Claude Code" /><span class="state">{{ words(claude.state()) }}</span>
        @switch (claude.state()?.state) {
          @case ('not-installed') { <button swanButton type="button" (click)="claude.setUp('install')">Install…</button> }
          @case ('signed-out') { <button swanButton type="button" (click)="claude.setUp('signin')">Sign In…</button> }
          @case ('other-sign-in') { <button swanButton type="button" title="Claude Code is signed in, but not with a subscription this app knows, so asking it could cost money. No model of it is offered." (click)="claude.setUp('signin')">Sign In…</button> }
        }
      </div>
      <div class="line">
        <swan-name-label [emoji]="openCodeEmoji" text="OpenCode" /><span class="state">{{ openCodeWords(openCode.state()) }}</span>
        @if (canStartOpenCode()) { <button swanButton type="button" [disabled]="openCode.starting()" (click)="openCode.start()">{{ openCode.starting() ? 'Starting…' : 'Start OpenCode' }}</button> }
      </div>
      @for (line of lines(); track line.server.url) {
        <div class="line">
          <swan-name-label [title]="line.server.name" [emoji]="servers.emojiOf(line.server)" [text]="line.server.name" /><span class="state">{{ line.words }}</span>
          @if (line.isOffHere) {
            @if (line.canStart) { <button swanButton type="button" [disabled]="servers.starting()" (click)="servers.startStudio()">{{ servers.starting() ? 'Starting…' : 'Start Server' }}</button> }
            @else { <button swanButton look="plain" class="link" type="button" [title]="studio" (click)="getStudio()">Get LM Studio</button> }
          }
        </div>
      } @empty { @if (!servers.isKnown()) { <p>Checking…</p> } }
      @if (more() > 0) { <p>And {{ more() }} more, on the Models screen.</p> }
      <swan-problem-bar [text]="linkProblem() ?? claude.problem() ?? openCode.problem() ?? servers.problem()" />
      <div class="line">
        <button swanButton type="button" [disabled]="looking()" (click)="look()">{{ looking() ? 'Looking…' : 'Look Again' }}</button>
        <button swanButton type="button" (click)="toModels()">Add Another Machine…</button>
      </div>
      @if (servers.computers().length) { <p>Your own Tailscale machines are looked at by themselves each time the app opens.</p> }
    </swan-set-up-step>
  `,
  styles: `
    :host { display: block; }
    p { margin: 0; color: var(--swan-quiet); }
    .line { display: flex; align-items: center; gap: 8px; min-height: 20px; }
    .state { margin-left: auto; color: var(--swan-quiet); white-space: nowrap; }
    .link { color: var(--swan-control); text-decoration: underline; }
  `,
})
export class ModelsStepComponent {
  protected readonly models = inject(ModelsStore);
  protected readonly servers = inject(ServersStore);
  protected readonly claude = inject(ClaudeStateStore);
  protected readonly openCode = inject(OpenCodeStateStore);
  private readonly bridge = inject(SWAN_BRIDGE);
  private readonly desk = inject(SWAN_DESK);
  private readonly shell = inject(SWAN_SHELL);
  protected readonly words = claudeWords;
  protected readonly openCodeWords = openCodeWords;
  protected readonly openCodeEmoji = EMOJI.openCode;
  protected readonly canStartOpenCode = computed(() => { const now = this.openCode.state(); return now?.state === 'off' && now.canStart; });
  protected readonly studio = GET_STUDIO;
  protected readonly looking = signal(false);
  protected readonly linkProblem = signal<string | null>(null);

  protected readonly lines = computed(() => this.servers.servers().slice(0, MOST).map(server => {
    const state = this.servers.stateOf(server.url), isHere = server.from === 'here';
    return { server, words: serverWords(state, isHere), isOffHere: isHere && state.state === 'off', canStart: state.state === 'off' && state.canStart };
  }));
  protected readonly more = computed(() => this.servers.servers().length - MOST);

  constructor() {
    // The first look is the app's own, as it starts. This is for when the panel is opened later.
    if (this.servers.isKnown()) void this.models.refresh();
  }

  protected async look(): Promise<void> {
    this.looking.set(true);
    this.servers.problem.set(null);
    this.linkProblem.set(null);
    try { await this.models.refresh(); } finally { this.looking.set(false); }
  }

  protected toModels(): void {
    this.desk.show('models');
    this.shell.closePanel();
  }

  protected async getStudio(): Promise<void> {
    const answer = await this.bridge.files.openLink(GET_STUDIO);
    this.linkProblem.set('problem' in answer ? answer.problem : null);
  }
}
