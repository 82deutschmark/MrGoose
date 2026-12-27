/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: All that is known about one world: a summary by the operator's own model, the names that come back, what every scenario
 *          shares, and each scenario. The middle of the Dossier screen.
 * SRP/DRY check: Pass - WorldPage in DossierView.swift. What belongs together is worlds.ts, asking is dossier.store.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { MenuEntry, World } from '../contracts';
import { SendMenuComponent } from '../desk/send-menu.component';
import { SWAN_MODELS } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { CardComponent } from '../kit/card.component';
import { copyText } from '../kit/copy';
import { EMOJI } from '../kit/emoji';
import { MenuComponent } from '../kit/menu.component';
import { NameLabelComponent } from '../kit/name-label.component';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { CopyKeyComponent } from './copy-key.component';
import { DossierStore } from './dossier.store';
import { WorldSceneComponent } from './world-scene.component';
import { ownOf, sharedOf, textOf, titleOf } from './worlds';

@Component({
  selector: 'swan-world-page',
  imports: [ButtonDirective, CardComponent, CopyKeyComponent, MenuComponent, NameLabelComponent, PaneHeaderComponent, ProblemBarComponent, SendMenuComponent, WorldSceneComponent],
  template: `
    <swan-pane-header [emoji]="world().blackBox ? emoji.blackBox : emoji.wave" [title]="world().challenge + ', ' + titleOf(world())">
      @if (isWriting()) { <button swanButton type="button" (click)="store.stop()">Stop</button> }
      @else { <button swanButton type="button" [disabled]="nobody()" [title]="help()" (click)="store.summarize(world())">{{ world().summary ? 'Ask Again' : 'Ask My Model' }}</button> }
      <swan-send-menu [text]="text()" screen="dossier" [origin]="null" />
      <button swanButton type="button" (click)="copy(text())">Copy</button>
      <swan-menu [entries]="more" (picked)="store.forget(world().id)">More</swan-menu>
    </swan-pane-header>
    <swan-problem-bar [text]="store.problem()" />
    <!-- A new one for each world, so it starts at the top with everything folded. -->
    @for (id of [world().id]; track id) {
      <div class="page" tabindex="0" role="region" aria-label="The world">
        @if (world().summary || isWriting()) {
          <swan-card>
            <h3><swan-name-label [emoji]="emoji.answer" text="In short" /></h3>
            @if (world().summary) { <p>{{ world().summary }}</p> }
            <p class="quiet" aria-live="polite">{{ isWriting() ? store.writing()!.saying : 'Written by ' + world().summaryBy + '. A model can get things wrong; the briefs below are the source.' }}</p>
          </swan-card>
        }
        @if (names().length) {
          <swan-card>
            <h3><swan-name-label [emoji]="emoji.names" [text]="'Names that come back (' + names().length + ')'" /></h3>
            <div class="keys">@for (name of names(); track name.text) { <swan-copy-key [text]="name.text" [count]="name.count" /> }</div>
            <p class="quiet">Click a name to copy it.</p>
          </swan-card>
        }
        @if (shared().length) { <swan-card><h3><swan-name-label [emoji]="emoji.background" text="The world" /></h3><p>{{ shared().join('\\n\\n') }}</p></swan-card> }
        @for (scene of world().scenes; track scene.id) { <swan-world-scene [scene]="scene" [own]="world().scenes.length > 1 ? ownOf(scene, shared()) : []" /> }
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; background: var(--swan-ground); }
    .page { display: flex; flex: 1 1 0; flex-direction: column; gap: 8px; min-height: 0; padding: 8px; overflow-y: auto; border-top: 1px solid var(--swan-line); }
    .page:focus-visible { outline-offset: -2px; }
    .page > * { flex: none; }
    p { max-width: 80ch; margin: 6px 0 0; white-space: pre-line; overflow-wrap: anywhere; }
    .quiet { color: var(--swan-quiet); font-size: 11px; }
    .keys { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
  `,
})
export class WorldPageComponent {
  readonly world = input.required<World>();
  protected readonly store = inject(DossierStore);
  private readonly models = inject(SWAN_MODELS);
  protected readonly emoji = EMOJI;
  protected readonly titleOf = titleOf;
  protected readonly ownOf = ownOf;
  protected readonly more: MenuEntry[] = [{ kind: 'item', id: 'forget', label: 'Forget This World', danger: true }];

  protected readonly text = computed(() => textOf(this.world()));
  protected readonly names = computed(() => this.store.namesOf(this.world()));
  protected readonly shared = computed(() => sharedOf(this.world()));
  protected readonly isWriting = computed(() => this.store.writing()?.world === this.world().id);
  protected readonly nobody = computed(() => this.models.nonePicked());
  protected readonly help = computed(() => (this.nobody() ? 'Pick a main model on the Models screen first.'
    : 'Your own model writes a short summary of this world. Nothing else is sent anywhere.'));
  protected readonly copy = copyText;
}
