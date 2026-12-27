/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The window of the Swan Singer layout: sidebar, the screen that shows, the bar over it for a text that could not go back,
 *          the Set Up panel and the place for questions. It wakes the stores that have to run from the first second
 *          whatever screen shows, and opens Set Up once for a new person.
 *          Usable from 960 x 560: only the sidebar has a width of its own, the screen gets the rest and scrolls inside.
 * SRP/DRY check: Pass - RootView and MainWindow in SwanSingerApp.swift. The parts are components of their own.
 */
import { NgComponentOutlet } from '@angular/common';
import { Component, ElementRef, Injector, ViewEncapsulation, computed, effect, inject, signal, viewChild, type Type } from '@angular/core';
import type { InjectionToken } from '@angular/core';
import { SCREENS } from '../desk/screens';
import { SWAN_ARENA, SWAN_CHAT, SWAN_DESK, SWAN_DOSSIER, SWAN_LIBRARY, SWAN_MODELS, SWAN_PAST, SWAN_TRIES } from '../desk/tokens';
import { DialogHostComponent } from '../kit/dialog-host.component';
import { kept } from '../kit/kept';
import { PanelEdgeComponent } from '../kit/panel-edge.component';
import { SCREEN_LOADERS, SHELL_PARTS } from './registered';
import { ScreenSlotComponent } from './screen-slot.component';
import { ShellStore } from './shell.store';
import { SidebarComponent } from './sidebar.component';

export const SIDEBAR = { least: 124, usual: 140, most: 220 } as const;

/** Made when the window opens, in this order. The Arena reads the page from the start, and the others register with it. */
const EARLY: InjectionToken<unknown>[] = [SWAN_MODELS, SWAN_ARENA, SWAN_DOSSIER, SWAN_LIBRARY, SWAN_PAST, SWAN_TRIES, SWAN_CHAT];

@Component({
  selector: 'swan-root',
  imports: [DialogHostComponent, NgComponentOutlet, PanelEdgeComponent, ScreenSlotComponent, SidebarComponent],
  encapsulation: ViewEncapsulation.None,
  host: { class: 'swan-root swan-layout', '(dragover)': 'refuse($event)', '(drop)': 'refuse($event)' },
  template: `
    <swan-sidebar [width]="width()" [style.width.px]="width()" />
    <swan-panel-edge boxName="Width of the sidebar" [size]="width()" [least]="sidebar.least" [most]="sidebar.most" [usual]="sidebar.usual" (sizeChange)="width.set($event)" />
    <main class="main">
      <ng-container *ngComponentOutlet="stuckBar()" />
      @if (shown(); as screen) { <swan-screen-slot [screen]="screen" /> }
    </main>
    @if (shell.panel(); as panel) {
      <dialog #panel class="panel" aria-label="Set Up" (cancel)="$event.preventDefault(); shell.closePanel()"><swan-screen-slot [screen]="panel" /></dialog>
    }
    <swan-dialog-host />
  `,
  styleUrls: ['../kit/swan.css', './shell.css'],
})
export class SwanRoot {
  private readonly injector = inject(Injector);
  private readonly desk = inject(SWAN_DESK);
  protected readonly shell = inject(ShellStore);
  protected readonly sidebar = SIDEBAR;
  protected readonly width = kept<number>('shell.sidebarWidth', SIDEBAR.usual);
  protected readonly stuckBar = signal<Type<unknown> | null>(null);
  private readonly panel = viewChild<ElementRef<HTMLDialogElement>>('panel');

  /** The Desk's screen, or the first one that is there while that one is not registered. */
  protected readonly shown = computed(() => {
    const wanted = this.desk.screen();
    return SCREEN_LOADERS[wanted] ? wanted : SCREENS.find(screen => SCREEN_LOADERS[screen.id])?.id ?? null;
  });

  constructor() {
    void SHELL_PARTS.stuckBar?.().then(part => this.stuckBar.set(part));
    for (const token of EARLY) this.wake(token);
    if (SCREEN_LOADERS.setUp && !this.shell.wasSetUpSeen() && this.injector.get(SWAN_MODELS, null)?.nonePicked()) this.shell.openPanel('setUp');
    effect(() => { document.title = SCREENS.find(screen => screen.id === this.shown())?.name ?? 'Swan Singer'; });
    effect(() => {
      const panel = this.panel()?.nativeElement;
      if (panel && !panel.open) panel.showModal();
    });
  }

  /** One store that fails must not keep the window from opening. Its screen shows the failure when it is opened. */
  private wake(token: InjectionToken<unknown>): void {
    try {
      this.injector.get(token, null);
    } catch (error) {
      console.error(`${token} could not start.`, error);
    }
  }

  /** A file dropped beside a box would replace the whole app with that file. Boxes that take files stop the event themselves. */
  protected refuse(event: DragEvent): void {
    if (event.defaultPrevented || !event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'none';
  }
}
