/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Arena's Write view: the goal, the buttons, the tries, models, site and past attempts, the boxes of the page's form, the
 *          frame of the model drawer, and the foot with Put in Page and Send. In a low window the drawer gives way before the boxes do.
 * SRP/DRY check: Pass - WriteView of ArenaWrite.swift. The boxes, the models and Send are components of their own; the drawer's inside, the
 *          tries, the site and the past attempts are other groups' (SharedParts).
 */
import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, linkedSignal, signal, viewChild } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { ArenaDrawerComponent } from '../chat/arena-drawer.component';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { MenuComponent } from '../kit/menu.component';
import { PanelEdgeComponent } from '../kit/panel-edge.component';
import { PastButtonComponent } from '../past/past-button.component';
import { PastStripComponent } from '../past/past-strip.component';
import { SiteBarComponent } from '../sites/site-bar.component';
import { TryBarComponent } from '../tries/try-bar.component';
import { ArenaShared } from './arena-shared';
import type { ArenaTab } from './arena-tab';
import { FollowUpBarComponent } from './follow-up-bar.component';
import { FormBoxesComponent } from './form-boxes.component';
import { ModelsBarComponent } from './models-bar.component';
import { roomyPlaces } from './roomy-places';
import { ReplacedBarComponent } from './replaced-bar.component';
import { SendButtonComponent } from './send-button.component';
import { SubmitButtonComponent } from './submit-button.component';

const DRAWER = { least: 180, most: 600, usual: 280 } as const;
/** What the boxes keep above the drawer. */
const BOXES_LEAST = 90;

@Component({
  selector: 'swan-arena-write',
  imports: [ArenaDrawerComponent, ButtonDirective, EmptyPaneComponent, FollowUpBarComponent, FormBoxesComponent, MenuComponent, ModelsBarComponent, PanelEdgeComponent, PastButtonComponent, PastStripComponent, ReplacedBarComponent, SendButtonComponent, SiteBarComponent, SubmitButtonComponent, TryBarComponent],
  template: `
    @if (tab().scenario(); as scenario) {
      <button class="goal" type="button" [class.whole]="isWhole()" [attr.aria-expanded]="isWhole()" [title]="isWhole() ? 'Click to fold the goal' : 'Click for the whole goal'" (click)="isWhole.set(!isWhole())">
        <span aria-hidden="true">{{ emoji.goal }}</span><span class="words">{{ scenario.goal }}</span>
      </button>
    }
    <div class="tools">
      <swan-past-button screen="arena" />
      <button swanButton class="right" type="button" title="Use after you change the form on the page" [disabled]="tab().busy()" (click)="tab().readFormAgain()">Read Form</button>
      <swan-menu [entries]="places()" [disabled]="tab().busy() || !canAdd()" help="Add a surface to the form on the page" (picked)="add($event)">Add Surface</swan-menu>
    </div>
    <swan-try-bar [tab]="tab().id" />
    <swan-follow-up-bar [tab]="tab()" />
    <swan-models-bar [tab]="tab()" />
    <swan-site-bar [tab]="tab().id" />
    <swan-past-strip screen="arena" />
    <swan-replaced-bar [tab]="tab().id" />
    <div #room class="room">
      @if (tab().pageMatches()) { <swan-form-boxes [tab]="tab()" /> } @else {
        <swan-empty-pane [emoji]="emoji.write" title="The page is on another scenario" text="Switch the page to the scenario picked above to write for it.">
          <button swanButton type="button" [disabled]="tab().busy()" (click)="tab().switchPage()">Switch the Page</button>
        </swan-empty-pane>
      }
      @if (shared.drawerOpen()) {
        <swan-panel-edge side="top" boxName="Height of the model drawer" [size]="height()" [least]="drawer.least" [most]="drawer.most" [usual]="drawer.usual" (sizeChange)="shared.drawerHeight.set($event)" />
        <swan-arena-drawer [tab]="tab().id" [style.height.px]="height()" />
      }
    </div>
    <div class="foot">
      <button swanButton type="button" title="Ask your own model about this scenario (Ctrl+J)" [attr.aria-expanded]="shared.drawerOpen()" (click)="shared.drawerOpen.set(!shared.drawerOpen())">{{ shared.drawerOpen() ? 'Hide Model' : 'Ask a Model' }}</button>
      <button swanButton class="right" look="prominent" type="button" title="Fills the form. Nothing is sent by this." [disabled]="tab().busy() || !tab().pageMatches() || !tab().texts.canFill()" (click)="tab().fill()">Put in Page</button>
      <swan-send-button [tab]="tab()" />
      <swan-submit-button [tab]="tab()" />
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 0; }
    :host > * { flex: none; }
    .goal { display: flex; align-items: baseline; gap: 4px; max-height: 40%; padding: 6px 8px; overflow: auto; border: 0; background: var(--swan-panel); font: inherit; text-align: left; cursor: default; }
    .goal:focus-visible { outline-offset: -2px; }
    .goal > :first-child { flex: none; width: 18px; text-align: center; }
    .words { min-width: 0; overflow-wrap: anywhere; }
    .goal:not(.whole) .words { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
    .tools, .foot { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding: 5px 8px; }
    .right { margin-left: auto; }
    :host > .room { display: flex; flex: 1 1 0; flex-direction: column; min-height: 0; overflow: hidden; border: solid var(--swan-line); border-width: 1px 0; }
    swan-form-boxes, swan-empty-pane { flex: 1 1 0; }
    swan-panel-edge { margin: -3px 0; }
    swan-arena-drawer { display: block; flex: none; min-height: 0; overflow: hidden; }
    .foot { padding: 8px; }
  `,
})
export class ArenaWriteComponent {
  readonly tab = input.required<ArenaTab>();
  protected readonly shared = inject(ArenaShared);
  protected readonly emoji = EMOJI;
  protected readonly drawer = DRAWER;
  private readonly room = viewChild.required<ElementRef<HTMLElement>>('room');
  private readonly space = signal(1000);

  /** Folded again for each scenario. */
  protected readonly isWhole = linkedSignal({ source: () => this.tab().scenarioId(), computation: () => false });
  protected readonly height = computed(() => Math.min(this.shared.drawerHeight(), Math.max(this.space() - BOXES_LEAST, 150)));
  protected readonly canAdd = computed(() => this.tab().pageMatches() && this.tab().form()?.canAdd === true && this.places().length > 0);
  private readonly open = computed(() => { const form = this.tab().form(), scenario = this.tab().scenario(); return form && scenario && this.tab().pageMatches() ? roomyPlaces(form, scenario) : []; });
  protected readonly places = computed<MenuEntry[]>(() => this.open().map(({ key, label, service }) => ({ kind: 'item', id: key, label, hint: service })));

  constructor() {
    const sizes = new ResizeObserver(([{ contentRect }]) => this.space.set(contentRect.height));
    afterNextRender(() => sizes.observe(this.room().nativeElement));
    inject(DestroyRef).onDestroy(() => sizes.disconnect());
  }

  protected add(key: string): void { const place = this.open().find(one => one.key === key); if (place) this.tab().addSurface(place); }
}
