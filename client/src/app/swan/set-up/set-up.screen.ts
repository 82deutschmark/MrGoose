/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Set Up: five short steps, all optional, in the panel the shell lays over the screen. It opens by itself for somebody who has
 *          picked no model yet, and later from the card at the foot of the sidebar or the menu.
 * SRP/DRY check: Pass - SetupView.swift. The panel is the shell's, the steps with something to look up are components of their own.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { SWAN_ARENA, SWAN_BRIDGE, SWAN_DESK, SWAN_SHELL } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { ModelsStore } from '../models/models.store';
import { RoleMenusComponent } from '../models/role-menus.component';
import { AssistantStepComponent } from './assistant-step.component';
import { ModelsStepComponent } from './models-step.component';
import { ResultsStepComponent } from './results-step.component';
import { SetUpStepComponent } from './set-up-step.component';

@Component({
  selector: 'swan-set-up-screen',
  imports: [AssistantStepComponent, ButtonDirective, ModelsStepComponent, ProblemBarComponent, ResultsStepComponent, RoleMenusComponent, SetUpStepComponent],
  template: `
    <header>
      <span class="swan" aria-hidden="true">🦢</span>
      <div><h1>Set up Swan Singer</h1><p>Five short steps, all optional. What you choose is kept in your own settings on this computer, never in the app itself.</p></div>
    </header>
    <swan-set-up-step [number]="1" emoji="🦢" title="Sign in to the Arena" [isDone]="signedIn() === true" [state]="signInWords()">
      <div class="line"><p>Sign in on the Arena page, as you would in a browser. You stay signed in on this computer.</p><button swanButton type="button" (click)="showArena()">Show the Arena</button></div>
    </swan-set-up-step>
    <swan-models-step />
    <swan-set-up-step [number]="3" [emoji]="main" title="Pick who answers" [isDone]="!models.nonePicked()">
      @if (models.nonePicked() && !models.choices().length) { <span>Nothing to pick yet. Step 2 comes first.</span> }
      @else { <p>The fallback steps in when the main model does not answer.</p><swan-role-menus /> }
    </swan-set-up-step>
    <swan-results-step />
    <swan-assistant-step />
    <footer>
      <p>Your settings are files in this computer's own MrGoose folder. Anyone you give the app to starts with empty ones.</p>
      <button swanButton class="folder" type="button" title="Opens the folder with this layout's files" (click)="showSettings()">Show Settings Folder</button>
      <button swanButton look="prominent" type="button" autofocus (click)="shell.closePanel()">Done</button>
    </footer>
    <swan-problem-bar [text]="problem()" />
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 8px; box-sizing: border-box; padding: 12px; background: var(--swan-ground); font-size: 12px; }
    header { display: flex; align-items: center; gap: 10px; padding: 0 4px; }
    .swan { font-size: 40px; line-height: 1.1; }
    h1 { font-size: 17px; font-weight: 600; }
    p { margin: 0; color: var(--swan-quiet); }
    .line { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .line button { flex: none; }
    footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 0 4px; }
    .folder { margin-left: auto; }
    footer button { flex: none; }
  `,
})
export class SetUpScreen {
  protected readonly models = inject(ModelsStore);
  protected readonly shell = inject(SWAN_SHELL);
  private readonly desk = inject(SWAN_DESK);
  private readonly arena = inject(SWAN_ARENA);
  private readonly bridge = inject(SWAN_BRIDGE);
  protected readonly problem = signal<string | null>(null);
  protected readonly main = EMOJI.main;

  /** Only what a page has already told the app. Nothing is asked for this. */
  protected readonly signedIn = computed(() => {
    const known = [this.arena.front(), ...this.arena.tabs()].map(tab => tab.challenge()?.signedIn).filter(one => one !== undefined);
    return known.length ? known[0] : null;
  });
  protected readonly signInWords = computed(() => ({ true: 'Signed in', false: 'Not signed in', null: 'Shows once you open a challenge' })[`${this.signedIn()}`]);

  protected async showSettings(): Promise<void> {
    const answer = await this.bridge.files.showSettings();
    this.problem.set('problem' in answer ? answer.problem : null);
  }

  protected showArena(): void {
    this.desk.show('arena');
    this.shell.closePanel();
  }
}
