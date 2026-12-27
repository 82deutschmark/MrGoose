/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The open menu itself: items, headings, dividers and groups, which open a list of the same kind beside them. Arrow keys,
 *          Home, End, letters, Return and Escape work. It lies in the browser's top layer, so nothing cuts it off.
 *          Used by swan-menu and, for right-click menus, by swan-dialog-host; screens use those two.
 * SRP/DRY check: Pass - one list for both kinds of menu. Where it goes is floating.ts.
 */
import { Component, ElementRef, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { placeBeside, placeUnder, windowSize, type Box } from './floating';
import { IconComponent } from './icon.component';

@Component({
  selector: 'swan-menu-list',
  imports: [IconComponent],
  host: { popover: 'manual', role: 'menu', '[attr.aria-label]': 'label() || null', '(keydown)': 'press($event)', '(contextmenu)': '$event.preventDefault()' },
  template: `
    @for (entry of entries(); track $index; let index = $index) {
      @switch (entry.kind) {
        @case ('divider') { <div class="divider" role="separator"></div> }
        @case ('heading') { <div class="heading">{{ entry.label }}</div> }
        @case ('item') {
          <button type="button" tabindex="-1" [attr.role]="entry.ticked === undefined ? 'menuitem' : 'menuitemcheckbox'" [attr.aria-checked]="entry.ticked ?? null"
            [class.danger]="entry.danger" [disabled]="entry.disabled ?? false" (pointerenter)="over($event, null)" (click)="picked.emit(entry.id)">
            @if (hasTicks()) { <span class="tick">@if (entry.ticked) { <swan-icon name="check" [size]="11" /> }</span> }
            <span class="label">{{ entry.label }}</span>
            @if (entry.hint) { <span class="hint">{{ entry.hint }}</span> }
          </button>
        }
        @case ('group') {
          <button type="button" role="menuitem" tabindex="-1" aria-haspopup="menu" [attr.aria-expanded]="open()?.index === index" [disabled]="entry.disabled ?? false"
            (pointerenter)="over($event, index)" (click)="unfold($event, index, true)">
            @if (hasTicks()) { <span class="tick"></span> }
            <span class="label">{{ entry.label }}</span><swan-icon name="chevron-right" [size]="9" />
          </button>
          @if (open(); as shown) {
            @if (shown.index === index) {
              <swan-menu-list [entries]="entry.entries" [label]="entry.label" [anchor]="shown.anchor" [isBeside]="true" [takesKeys]="shown.takesKeys"
                (picked)="picked.emit($event)" (closed)="foldUp(shown.button)" />
            }
          }
        }
      }
    }
  `,
  styles: `
    :host { position: fixed; inset: auto; min-width: 120px; max-width: min(420px, calc(100vw - 12px)); max-height: calc(100vh - 12px); margin: 0; padding: 4px; overflow: hidden auto; border: 0; border-radius: 6px;
      background: var(--swan-panel); box-shadow: var(--swan-float); color: var(--swan-text); font: 12px/1.3 var(--swan-sans); text-align: left; white-space: normal; }
    button { display: flex; align-items: center; gap: 6px; width: 100%; min-height: 22px; padding: 2px 8px; border: 0; border-radius: 4px; background: none; text-align: left; cursor: default; }
    button:focus, button[aria-expanded="true"] { outline: none; background: var(--swan-control); color: var(--swan-on-accent); }
    button:disabled { background: none; color: var(--swan-quiet); opacity: .7; }
    .danger:not(:focus) { color: var(--swan-problem); }
    .label { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .hint { flex: none; color: var(--swan-quiet); font-size: 11px; }
    button:focus .hint { color: inherit; }
    .tick { display: inline-flex; flex: none; width: 11px; }
    .heading { padding: 4px 8px 2px; color: var(--swan-quiet); font-size: 11px; font-weight: 600; }
    .divider { height: 1px; margin: 4px 8px; background: var(--swan-line); }
  `,
})
export class MenuListComponent {
  readonly entries = input.required<MenuEntry[]>();
  readonly label = input('');
  /** What it belongs to, or a point of the window as a box without a size. */
  readonly anchor = input.required<Box>();
  readonly isBeside = input(false);
  readonly takesKeys = input(true);
  readonly picked = output<string>();
  /** Escape, Tab, or the arrow that leads back out of a group. */
  readonly closed = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly open = signal<{ index: number; button: HTMLElement; anchor: Box; takesKeys: boolean } | null>(null);
  protected readonly hasTicks = computed(() => this.entries().some(entry => entry.kind === 'item' && entry.ticked !== undefined));

  constructor() {
    afterNextRender(() => {
      this.host.showPopover();
      const size = { width: this.host.offsetWidth, height: this.host.offsetHeight };
      const { left, top } = this.isBeside() ? placeBeside(this.anchor(), size, windowSize()) : placeUnder(this.anchor(), size, windowSize(), 2);
      this.host.style.left = `${left}px`;
      this.host.style.top = `${top}px`;
      if (this.takesKeys()) (this.rows().find(row => row.ariaChecked === 'true') ?? this.rows()[0])?.focus();
    });
  }

  /** The buttons of this list that can be used, without those of an open group. */
  private rows(): HTMLElement[] {
    return [...this.host.querySelectorAll<HTMLButtonElement>(':scope > button')].filter(row => !row.disabled);
  }

  protected over(event: PointerEvent, group: number | null): void {
    const row = event.currentTarget as HTMLElement;
    if (group === null) this.open.set(null);
    else if (this.open()?.index !== group) this.unfold(event, group, false);
    row.focus({ preventScroll: true });
  }

  protected unfold(event: Event, index: number, takesKeys: boolean): void {
    const button = event.currentTarget as HTMLElement;
    // A list that is open for the mouse is made anew when the keyboard goes into it.
    this.open.set(null);
    queueMicrotask(() => this.open.set({ index, button, anchor: button.getBoundingClientRect(), takesKeys }));
  }

  protected foldUp(button: HTMLElement): void {
    this.open.set(null);
    button.focus();
  }

  protected press(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const rows = this.rows(), at = rows.findIndex(row => row === document.activeElement);
    const row = rows[at];
    event.stopPropagation();
    switch (event.key) {
      case 'ArrowDown': rows[(at + 1) % rows.length]?.focus(); break;
      case 'ArrowUp': rows.at(at <= 0 ? -1 : at - 1)?.focus(); break;
      case 'Home': rows[0]?.focus(); break;
      case 'End': rows.at(-1)?.focus(); break;
      case 'ArrowRight': if (row?.ariaHasPopup) row.click(); break;
      case 'ArrowLeft': if (this.isBeside()) this.closed.emit(); break;
      case 'Escape': case 'Tab': this.closed.emit(); break;
      case 'Enter': case ' ': row?.click(); break;
      default: {
        if (event.key.length !== 1) return;
        const letter = event.key.toLowerCase();
        [...rows.slice(at + 1), ...rows.slice(0, at + 1)].find(one => one.querySelector('.label')?.textContent?.trim().toLowerCase().startsWith(letter))?.focus();
      }
    }
    event.preventDefault();
  }
}
