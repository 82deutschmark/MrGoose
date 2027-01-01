/*
 * Author: Claude Opus 5.6; no limit on tabs, the way from the All Tabs menu to the list of what is running, and the words of a chat
 *         that can go on, by Claude Mythos 5.2 (31-Dec-2026)
 * Date: 31-Dec-2026
 * PURPOSE: The row of tabs above the Arena page: how each one is doing, its name and model, making, copying, moving, naming and
 *          closing. In a narrow row the models go first, then it scrolls with the front tab in view. With more than three tabs the
 *          All Tabs menu at its end lists them all, and its first entry shows the same tabs as a list with room for more
 *          (running-list.component.ts).
 * SRP/DRY check: Pass - ArenaTabRow.swift. What a tab does is ArenaTabsStore; the right-click menu is the shell's (SwanDialogs).
 */
import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { SWAN_DIALOGS } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { MenuComponent } from '../kit/menu.component';
import { PopoverComponent } from '../kit/popover.component';
import type { ArenaTab } from './arena-tab';
import { ArenaTabsStore } from './arena-tabs.store';
import { TabMarkComponent } from './tab-mark.component';
import { COPY_COUNTS, stateWords } from './tab-state';

/** Below this for each tab, the names of the models go. */
const ROOM_FOR_MODEL = 190;
/** The first entry of the All Tabs menu. No tab has this id. */
const SHOW_LIST = 'show-what-is-running';

@Component({
  selector: 'swan-arena-tab-row',
  imports: [ButtonDirective, IconComponent, MenuComponent, PopoverComponent, TabMarkComponent],
  host: { '[class.alone]': 'isAlone()' },
  template: `
    <div #list class="list" role="tablist" aria-label="Arena tabs">
      @for (tab of store.tabs(); track tab.id) {
        <div class="tab" [class.front]="tab === store.front()" [attr.data-tab]="tab.id" [title]="help(tab)" (contextmenu)="menu($event, tab)">
          <button class="show" type="button" role="tab" [attr.aria-selected]="tab === store.front()" [attr.aria-label]="tab.title() + ', ' + said(tab)" (click)="store.toFront(tab.id)">
            <swan-tab-mark [state]="tab.state()" /><span class="title">{{ tab.title() }}</span>
            @if (showsModels() && tab.modelName()) { <span class="model">{{ tab.modelName() }}</span> }
          </button>
          @if (!isAlone()) { <button class="close" type="button" aria-label="Close Tab" title="Close Tab" (click)="store.close(tab)"><swan-icon name="cross" [size]="8" /></button> }
        </div>
      }
    </div>
    @if (store.tabs().length > 3) { <swan-menu class="plain" [entries]="all()" [help]="'All ' + store.tabs().length + ' tabs'" label="All Tabs" (picked)="pick($event)"><swan-icon name="chevron-down" [size]="11" /></swan-menu> }
    <button swanButton look="plain" type="button" aria-label="New Tab" title="A tab for another try at this challenge (Ctrl+Alt+T)" (click)="store.add()"><swan-icon name="plus" [size]="12" /></button>
    <ng-content />
    <swan-popover [open]="named() !== null" [anchor]="list" [width]="300" (openChange)="store.renaming.set(null)">
      @if (named(); as tab) {
        <form (submit)="rename($event, tab, field.value)">
          <label>Name of This Tab<input #field type="text" autocomplete="off" spellcheck="false" [value]="tab.name()" [placeholder]="tab.code() || 'New'" /></label>
          <div><button swanButton type="button" (click)="store.renaming.set(null)">Cancel</button><button swanButton look="prominent" type="submit">OK</button></div>
        </form>
      }
    </swan-popover>
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 2px; flex: none; min-width: 0; height: 28px; padding: 0 6px; border-bottom: 1px solid var(--swan-line); background: var(--swan-panel); font-size: 11px; }
    :host(.alone) { height: 24px; }
    .list { display: flex; flex: 1; gap: 2px; min-width: 0; overflow: auto hidden; scrollbar-width: none; }
    .tab { display: flex; align-items: center; flex: none; gap: 2px; max-width: 240px; height: 22px; padding: 0 5px 0 7px; border-radius: 4px; }
    .tab:hover { background: var(--swan-ground); }
    .front { background: var(--swan-chip); }
    :host(.alone) .tab { background: none; }
    .show { display: flex; align-items: center; gap: 4px; min-width: 0; height: 100%; padding: 0; border: 0; background: none; font: inherit; cursor: default; }
    .title, .model { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .title { flex: 0 1 auto; }
    .front .title { font-weight: 600; }
    :host(.alone) .title { font-weight: 400; }
    .model { flex: 0 10 auto; min-width: 0; color: var(--swan-quiet); }
    .close { display: inline-flex; padding: 4px; border: 0; border-radius: 3px; background: none; color: var(--swan-quiet); opacity: 0; }
    .tab:hover .close, .front .close, .close:focus-visible { opacity: 1; }
    .close:hover { background: var(--swan-line); }
    button:focus-visible { outline-offset: -2px; }
    form { display: grid; gap: 8px; padding: 12px; }
    label { display: grid; gap: 4px; }
    form div { display: flex; justify-content: flex-end; gap: 6px; }
  `,
})
export class ArenaTabRowComponent {
  protected readonly store = inject(ArenaTabsStore);
  private readonly dialogs = inject(SWAN_DIALOGS);
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly width = signal(0);

  protected readonly isAlone = computed(() => this.store.tabs().length === 1);
  protected readonly showsModels = computed(() => this.width() / this.store.tabs().length > ROOM_FOR_MODEL);
  protected readonly named = computed(() => this.store.tabs().find(tab => tab.id === this.store.renaming()) ?? null);
  protected readonly all = computed<MenuEntry[]>(() => [
    // The same tabs as a list with room for more, on the Arena screen.
    { kind: 'item', id: SHOW_LIST, label: 'Show What Is Running' }, { kind: 'divider' },
    ...this.store.tabs().map((tab, at): MenuEntry => ({
      kind: 'item', id: tab.id, ticked: tab === this.store.front(), label: `${at + 1}  ${[tab.title(), tab.modelName()].filter(Boolean).join(', ')}: ${this.said(tab)}`,
    })),
  ]);

  constructor() {
    const sizes = new ResizeObserver(([{ contentRect }]) => this.width.set(contentRect.width));
    afterNextRender(() => sizes.observe(this.list().nativeElement));
    inject(DestroyRef).onDestroy(() => sizes.disconnect());
    effect(() => {
      const { id } = this.store.front(), list = this.list().nativeElement;
      this.showsModels();
      setTimeout(() => list.querySelector(`[data-tab="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    });
  }

  /** The mark in words. For a chat that goes on they say so. */
  protected said(tab: ArenaTab): string { return stateWords(tab.state(), tab.glance()); }
  protected help(tab: ArenaTab): string { return [tab.name(), tab.code(), tab.modelName(), this.said(tab)].filter(Boolean).join(', '); }

  /** From the All Tabs menu: the list of what is running, which goes to the Arena screen also from beside Chat, or a tab. */
  protected pick(id: string): void { if (id === SHOW_LIST) this.store.showList(); else this.store.toFront(id); }

  protected async menu(event: MouseEvent, tab: ArenaTab): Promise<void> {
    event.preventDefault();
    const all = this.store.tabs(), at = all.indexOf(tab);
    const divider: MenuEntry = { kind: 'divider' }, item = (id: string, label: string, disabled = false): MenuEntry => ({ kind: 'item', id, label, disabled });
    // The keyboard's own menu key gives no point.
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect(), point = event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : { x: box.left, y: box.bottom };
    const picked = await this.dialogs.menuAt(point, [
      item('rename', 'Rename…'), divider, item('copy:1', 'Make a Copy'),
      { kind: 'group', label: 'Make Copies', entries: COPY_COUNTS.map(count => item(`copy:${count}`, `${count} Copies`)) }, divider,
      item('left', 'Move Left', at === 0), item('right', 'Move Right', at === all.length - 1), divider, item('close', 'Close Tab', all.length === 1),
    ]);
    if (picked?.startsWith('copy:')) void this.store.copy(tab, Number(picked.slice(5)));
    else if (picked === 'rename') this.store.renaming.set(tab.id);
    else if (picked === 'left' || picked === 'right') this.store.move(tab, picked === 'left' ? -1 : 1);
    else if (picked === 'close') void this.store.close(tab);
  }

  /** An empty name goes back to showing the scenario. */
  protected rename(event: Event, tab: ArenaTab, name: string): void {
    event.preventDefault();
    tab.name.set(name.trim());
    this.store.renaming.set(null);
  }
}
