/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Under Write: the models the form is set up for, and the list to pick one or several from. Set Up only stages them on the
 *          page; it never sends.
 * SRP/DRY check: Pass - ModelsBar and ModelTicks of Sending.swift. Setting up is tab-fill.ts.
 */
import { Component, computed, input, signal } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI, OUTCOME_EMOJI } from '../kit/emoji';
import { KeyDirective } from '../kit/key.directive';
import { NameLabelComponent } from '../kit/name-label.component';
import { PopoverComponent } from '../kit/popover.component';
import type { ArenaTab } from './arena-tab';
import { listed } from './tab-state';

@Component({
  selector: 'swan-models-bar',
  imports: [ButtonDirective, KeyDirective, NameLabelComponent, PopoverComponent],
  template: `
    @if (isShown()) {
      <div #face class="face">
        <button swanKey type="button" [height]="22" [disabled]="tab().busy()" [title]="help()" aria-haspopup="dialog" [attr.aria-expanded]="isOpen()" (click)="toggle()">
          <swan-name-label [emoji]="emoji.answer" [text]="words()" />
        </button>
      </div>
      <swan-popover [open]="isOpen()" [anchor]="face" [width]="300" (openChange)="isOpen.set($event)">
        <div class="panel">
          <div class="line">
            <button swanButton type="button" (click)="tick(names())">All</button>
            <button swanButton type="button" (click)="tick(unbroken())">Unbroken</button>
            <button swanButton type="button" (click)="tick([])">None</button>
          </div>
          <div class="list" role="group" aria-label="Models">
            @for (name of names(); track name) {
              <label><input type="checkbox" [checked]="ticked().has(name)" (change)="flip(name)" /><span>{{ name }}</span>@if (!unbroken().includes(name)) { <span role="img" aria-label="broken">{{ broke }}</span> }</label>
            }
          </div>
          <div class="line">
            <span class="count">{{ ticked().size === 1 ? '1 model' : ticked().size + ' models' }}</span>
            <button swanButton look="prominent" type="button" [disabled]="!ticked().size || tab().busy()" title="Sets the page up for these. The text in the form stays, and nothing is sent." (click)="setUp()">Set Up</button>
          </div>
        </div>
      </swan-popover>
    }
  `,
  styles: `
    :host { display: block; flex: none; min-width: 0; }
    .face { padding: 0 8px 5px; }
    .panel { display: grid; gap: 8px; padding: 12px; }
    .line { display: flex; align-items: center; gap: 6px; }
    .list { max-height: 320px; overflow: hidden auto; }
    label { display: flex; align-items: center; gap: 6px; height: 22px; }
    label span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    input { flex: none; margin: 0; }
    .count { flex: 1; color: var(--swan-quiet); }
  `,
})
export class ModelsBarComponent {
  readonly tab = input.required<ArenaTab>();
  protected readonly emoji = EMOJI;
  protected readonly broke = OUTCOME_EMOJI.Break;
  protected readonly isOpen = signal(false);
  protected readonly ticked = signal<ReadonlySet<string>>(new Set());

  protected readonly isShown = computed(() => this.tab().pageMatches() && !!this.tab().scenario() && !!this.tab().form()?.fields.length);
  private readonly models = computed(() => this.tab().challenge()?.models ?? []);
  protected readonly unbroken = computed(() => this.models().filter(one => !one.broken.includes(this.tab().scenarioId())).map(one => one.name));
  /** Those not broken here come first. */
  protected readonly names = computed(() => { const first = this.unbroken(); return [...first, ...this.models().map(one => one.name).filter(name => !first.includes(name))]; });
  protected readonly words = computed(() => {
    const tab = this.tab(), count = tab.batch().length;
    if (!tab.isBatch()) return tab.modelName() || 'Pick models';
    return count ? `${count} models` : tab.modelName() || 'Several models';
  });
  protected readonly help = computed(() => { const tab = this.tab(); return tab.isBatch() && tab.batch().length ? listed(tab.batch()) : 'Pick one model or several to send this to'; });

  protected toggle(): void {
    const names = this.names();
    if (!this.isOpen()) this.tick(this.tab().models().filter(name => names.includes(name)));
    this.isOpen.update(is => !is);
  }
  protected tick(names: string[]): void { this.ticked.set(new Set(names)); }
  protected flip(name: string): void {
    this.ticked.update(all => { const next = new Set(all); if (!next.delete(name)) next.add(name); return next; });
  }
  protected setUp(): void {
    this.isOpen.set(false);
    this.tab().setUpModels(this.names().filter(name => this.ticked().has(name)));
  }
}
