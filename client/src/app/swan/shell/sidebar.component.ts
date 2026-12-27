/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The sidebar: the app's menu, the screens that are registered in Swan's order, the chats under them and the model
 *          card at the foot. The arrow keys go from row to row and show that screen. A chat's row marks itself with
 *          aria-current while it is the one that is open; the Chat row is then not lit (shell.css).
 * SRP/DRY check: Pass - the list and its places. Chats and the card are other groups' parts, given their inputs here.
 */
import { NgComponentOutlet } from '@angular/common';
import { Component, computed, inject, input, signal, type Type } from '@angular/core';
import type { ScreenId } from '../contracts';
import { SCREENS } from '../desk/screens';
import { SWAN_DESK } from '../desk/tokens';
import { NameLabelComponent } from '../kit/name-label.component';
import { AppMenuComponent } from './app-menu.component';
import { SCREEN_LOADERS, SHELL_PARTS } from './registered';

/** At this width and below, chats and the card show symbols only. */
const NARROW = 124;

@Component({
  selector: 'swan-sidebar',
  imports: [AppMenuComponent, NameLabelComponent, NgComponentOutlet],
  template: `
    <swan-app-menu />
    <nav aria-label="Screens" (keydown)="press($event)">
      @for (screen of screens; track screen.id) {
        <button type="button" class="screen-row" [class.chat]="screen.id === 'chat'" [attr.aria-current]="screen.id === desk.screen() ? 'page' : null" [title]="screen.name + ' (' + screen.shortcut + ')'" (click)="show(screen.id)">
          <swan-name-label [emoji]="screen.emoji" [text]="screen.name" />
        </button>
      }
      <ng-container *ngComponentOutlet="chatRows(); inputs: inputs()" />
    </nav>
    <ng-container *ngComponentOutlet="modelCard(); inputs: inputs()" />
  `,
})
export class SidebarComponent {
  readonly width = input.required<number>();
  protected readonly desk = inject(SWAN_DESK);
  protected readonly screens = SCREENS.filter(screen => SCREEN_LOADERS[screen.id]);
  protected readonly inputs = computed(() => ({ narrow: this.width() <= NARROW }));
  protected readonly chatRows = signal<Type<unknown> | null>(null);
  protected readonly modelCard = signal<Type<unknown> | null>(null);

  constructor() {
    void SHELL_PARTS.chatRows?.().then(part => this.chatRows.set(part));
    void SHELL_PARTS.modelCard?.().then(part => this.modelCard.set(part));
  }

  protected show(screen: ScreenId): void { this.desk.show(screen); }

  protected press(event: KeyboardEvent): void {
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!by || event.ctrlKey || event.altKey || event.shiftKey) return;
    const rows = [...(event.currentTarget as HTMLElement).querySelectorAll('button')];
    const at = rows.findIndex(row => row === document.activeElement);
    if (at === -1) return;
    event.preventDefault();
    const to = Math.min(rows.length - 1, Math.max(0, at + by));
    rows[to].focus();
    // The screens come first. A chat's row below them is another group's, and opens with Return.
    const screen = this.screens[to];
    if (screen && to !== at) this.show(screen.id);
  }
}
