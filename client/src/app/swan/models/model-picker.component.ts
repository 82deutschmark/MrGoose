/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Who answers in one chat: a button with the model's name and, over it, a list one can search, with stars. The models with a star
 *          come first, then those on the operator's own machines, then Claude Code, then OpenCode.
 * SRP/DRY check: Pass - ChatPicker.swift. It stands in models/, because the list is that of the stores here;
 *          Chat only gives it the model and hears which one was picked.
 */
import { Component, computed, inject, input, output, signal } from '@angular/core';
import type { ModelChoice } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { PopoverComponent } from '../kit/popover.component';
import { ModelsStore } from './models.store';
import { OpenCodeStateStore } from './opencode-state.store';
import { isOnDisk, isSameModel, modelId } from './roles';
import { ServersStore } from './servers.store';
import { SpinnerComponent } from './spinner.component';

/** Without capitals and accents. */
const folded = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

@Component({
  selector: 'swan-model-picker',
  imports: [ButtonDirective, IconComponent, PopoverComponent, SpinnerComponent],
  template: `
    <button #face class="face" type="button" aria-haspopup="dialog" [attr.aria-expanded]="isOpen()" title="Who answers. You can change it in the middle of a chat; the next one gets all of it." (click)="toggle()">
      <span>{{ chosen()?.name ?? 'Pick an Assistant' }}</span><swan-icon name="chevron-down" [size]="8" />
    </button>
    <swan-popover [open]="isOpen()" [anchor]="face" [width]="440" [height]="480" (openChange)="isOpen.set($event)">
      <div class="picker">
        <div class="top">
          <input type="search" placeholder="Find an assistant" aria-label="Find an assistant" autocomplete="off" spellcheck="false" [value]="query()" (input)="query.set($any($event.target).value)" />
          @if (servers.refreshing()) { <swan-spinner label="Looking" /> } @else { <button swanButton look="plain" type="button" aria-label="Refresh" title="Refresh" (click)="refresh()"><swan-icon name="refresh" /></button> }
        </div>
        @if (openCodeNote(); as note) {
          <div class="note"><span>{{ note }}</span>
            @if (canStart()) { <button swanButton type="button" [disabled]="openCode.starting()" (click)="openCode.start()">{{ openCode.starting() ? 'Starting…' : 'Start OpenCode' }}</button> }
          </div>
        }
        <div class="list">
          @for (group of groups(); track group.title) {
            <h3>{{ group.title }}</h3>
            @for (one of group.models; track one.id) {
              <div class="line">
                <button type="button" class="star" [class.on]="one.isStarred" [attr.aria-pressed]="one.isStarred" [attr.aria-label]="(one.isStarred ? 'Unstar ' : 'Star ') + one.choice.name" (click)="models.star(one.choice)">
                  <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M12 3l2.7 5.9 6.3.7-4.7 4.3 1.3 6.3-5.6-3.2-5.6 3.2 1.3-6.3-4.7-4.3 6.3-.7z" /></svg>
                </button>
                <button type="button" class="model" [attr.aria-pressed]="one.isChosen" (click)="pick(one.choice)">
                  <span class="name">{{ one.choice.name }}</span><span class="source">{{ one.source }}</span>
                  @if (one.isChosen) { <swan-icon class="tick" name="check" /> }
                </button>
              </div>
            }
          } @empty { <p>{{ query() ? 'Nothing found.' : 'No models found. Look under Models.' }}</p> }
        </div>
      </div>
    </swan-popover>
  `,
  styles: `
    :host { display: inline-flex; min-width: 0; }
    .face { display: inline-flex; align-items: center; gap: 4px; min-width: 0; height: 20px; padding: 0 3px; border: 0; border-radius: 4px; background: none; cursor: default; }
    .face:hover { background: var(--swan-chip); }
    .face span, .name, .source { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .picker { display: flex; flex-direction: column; height: 100%; }
    .top { display: flex; flex: none; align-items: center; gap: 8px; padding: 10px; border-bottom: 1px solid var(--swan-line); }
    .top input { flex: 1; }
    .note { display: flex; flex: none; align-items: center; gap: 8px; padding: 8px 10px; border-bottom: 1px solid var(--swan-line); color: var(--swan-quiet); }
    .note span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .list { flex: 1; min-height: 0; padding: 4px 10px 10px; overflow: auto; }
    h3 { padding: 8px 0 3px; color: var(--swan-quiet); font-size: 11px; }
    .line { display: flex; align-items: center; gap: 6px; border-top: 1px solid var(--swan-line); }
    .star, .model { border: 0; background: none; cursor: default; }
    .star { display: inline-flex; padding: 3px; color: var(--swan-pending); }
    .star path { fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linejoin: round; }
    .star.on path { fill: currentColor; }
    .model { display: grid; flex: 1; grid-template-columns: minmax(0, 1fr) auto; column-gap: 8px; padding: 4px; text-align: left; }
    .model:hover { background: var(--swan-ground); }
    .source { grid-row: 2; color: var(--swan-quiet); font-size: 11px; }
    .tick { grid-area: 1 / 2 / 3; align-self: center; color: var(--swan-control); }
    p { margin: 12px 0; color: var(--swan-quiet); }
  `,
})
export class ModelPickerComponent {
  readonly chosen = input.required<ModelChoice | null>();
  readonly picked = output<ModelChoice>();
  protected readonly models = inject(ModelsStore);
  protected readonly servers = inject(ServersStore);
  protected readonly openCode = inject(OpenCodeStateStore);
  protected readonly isOpen = signal(false);
  protected readonly query = signal('');

  protected readonly canStart = computed(() => { const now = this.openCode.state(); return now?.state === 'off' && now.canStart; });
  /** Nothing is said to those who have no OpenCode. */
  protected readonly openCodeNote = computed(() => this.openCode.problem() ?? (this.canStart() ? 'OpenCode is not running.' : null));

  protected readonly groups = computed(() => {
    const words = folded(this.query()).split(/\s+/).filter(Boolean), stars = this.models.stars(), chosen = this.chosen();
    const onDisk = new Set(this.servers.all().filter(one => isOnDisk(one.model)).map(one => modelId(one.choice)));
    const found = this.models.choices().map(choice => ({
      choice, id: modelId(choice), isStarred: stars.has(modelId(choice)), isChosen: isSameModel(choice, chosen),
      source: choice.route.kind === 'claude' ? 'Through your Claude sign-in' : choice.route.kind === 'openCode' ? this.openCode.find(choice)?.detail ?? choice.source : onDisk.has(modelId(choice)) ? `${choice.source}, on disk, loads when you ask` : choice.source,
    })).filter(({ choice }) => words.every(word => folded(`${choice.name} ${choice.model} ${choice.source}`).includes(word)));
    return [
      { title: 'Starred', models: found.filter(one => one.isStarred) },
      { title: 'Your Machines', models: found.filter(one => !one.isStarred && one.choice.route.kind === 'server') },
      { title: 'Your Subscriptions', models: found.filter(one => !one.isStarred && one.choice.route.kind === 'claude') },
      { title: 'OpenCode', models: found.filter(one => !one.isStarred && one.choice.route.kind === 'openCode') },
    ].filter(group => group.models.length);
  });

  protected toggle(): void {
    this.isOpen.update(isOpen => !isOpen);
    this.query.set('');
    if (!this.isOpen()) return;
    if (!this.models.choices().length) this.refresh();
    // it may have been opened since the last look
    else if (this.openCode.state()?.state !== 'ready') void this.openCode.refresh();
  }
  protected refresh(): void { void this.models.refresh(); }

  protected pick(choice: ModelChoice): void {
    this.isOpen.set(false);
    this.picked.emit(choice);
  }
}
