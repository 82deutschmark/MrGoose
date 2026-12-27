/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A button that opens a menu. What stands between the tags is the button's face. With the class "plain" on it the button
 *          has no frame and no arrow, for a symbol. Closes on a click elsewhere and when the window changes its size.
 * SRP/DRY check: Pass - the button and when it is open. The list is menu-list.component.ts; mg-select is MrGoose's own look.
 */
import { Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import type { MenuEntry } from '../contracts';
import type { Box } from './floating';
import { IconComponent } from './icon.component';
import { MenuListComponent } from './menu-list.component';

@Component({
  selector: 'swan-menu',
  imports: [IconComponent, MenuListComponent],
  host: { '(document:pointerdown)': 'outside($event)', '(window:resize)': 'close()', '(window:blur)': 'close()' },
  template: `
    <button #face class="face" type="button" aria-haspopup="menu" [attr.aria-expanded]="anchor() !== null" [attr.aria-label]="label() || null" [title]="help()"
      [disabled]="disabled()" (click)="toggle()" (keydown.arrowdown)="show(); $event.preventDefault()">
      <span class="slot"><ng-content /></span><swan-icon class="arrow" name="chevron-down" [size]="9" />
    </button>
    @if (anchor(); as box) { <swan-menu-list [entries]="entries()" [label]="label()" [anchor]="box" (picked)="pick($event)" (closed)="close(true)" /> }
  `,
  styles: `
    :host { display: inline-flex; flex: none; min-width: 0; max-width: 100%; }
    .face { display: inline-flex; align-items: center; gap: 5px; min-width: 0; max-width: 100%; height: 20px; padding: 0 6px 0 8px; border: 1px solid var(--swan-key-edge); border-radius: 5px;
      background: var(--swan-key); font: 12px/1 var(--swan-sans); white-space: nowrap; cursor: default; }
    .face:hover:not(:disabled), .face[aria-expanded="true"] { border-color: var(--swan-quiet); background: var(--swan-key-over); }
    .face:disabled { opacity: .45; }
    .slot { display: inline-flex; align-items: center; gap: 4px; min-width: 0; overflow: hidden; line-height: 1.3; }
    .arrow { color: var(--swan-quiet); }
    :host(.plain) .face { padding: 0 3px; border-color: transparent; background: none; }
    :host(.plain) .face:hover:not(:disabled), :host(.plain) .face[aria-expanded="true"] { background: var(--swan-chip); }
    :host(.plain) .arrow { display: none; }
  `,
})
export class MenuComponent {
  readonly entries = input.required<MenuEntry[]>();
  readonly label = input('');
  readonly disabled = input(false);
  readonly help = input('');
  readonly picked = output<string>();
  readonly openedChange = output<boolean>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly face = viewChild.required<ElementRef<HTMLButtonElement>>('face');
  /** Where the button was when it opened, or null while it is closed. */
  private readonly opened = signal<Box | null>(null);
  protected readonly anchor = computed(() => (this.disabled() ? null : this.opened()));

  protected toggle(): void { if (this.anchor()) this.close(true); else this.show(); }

  protected show(): void {
    if (this.anchor()) return;
    this.opened.set(this.face().nativeElement.getBoundingClientRect());
    this.openedChange.emit(true);
  }

  protected close(returnsKeys = false): void {
    if (!this.opened()) return;
    this.opened.set(null);
    if (returnsKeys) this.face().nativeElement.focus();
    this.openedChange.emit(false);
  }

  protected pick(id: string): void {
    this.close(true);
    this.picked.emit(id);
  }

  protected outside(event: Event): void {
    if (!event.composedPath().includes(this.host)) this.close();
  }
}
