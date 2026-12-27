/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The menu "Send To": a text to another screen, along with where it came from, or to the Library. It moves text inside
 *          the app only. Screens that are not registered are not offered.
 * SRP/DRY check: Pass - SendMenu in Desk.swift. The menu is kit/menu, the moving is the Desk's.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { MenuEntry, Origin, SharedParts, TakerId } from '../contracts';
import { MenuComponent } from '../kit/menu.component';
import { SCREEN_LOADERS } from '../shell/registered';
import { TAKER_IDS, screenRow } from './screens';
import { SWAN_DESK } from './tokens';

type From = SharedParts['sendMenu']['inputs']['screen'];

@Component({
  selector: 'swan-send-menu',
  imports: [MenuComponent],
  template: `<swan-menu [entries]="entries()" [disabled]="!text()" (picked)="send($event)">Send To</swan-menu>`,
  styles: `:host { display: inline-flex; flex: none; }`,
})
export class SendMenuComponent {
  readonly text = input.required<string>();
  readonly screen = input.required<From>();
  /** Left out: the screen's own origin. null: it came from no box. */
  readonly origin = input<Origin | null>();
  private readonly desk = inject(SWAN_DESK);

  protected readonly entries = computed<MenuEntry[]>(() => {
    const takers = TAKER_IDS.filter(id => id !== this.screen() && SCREEN_LOADERS[id]).map(item);
    const library = this.screen() !== 'library' && SCREEN_LOADERS.library
      ? [{ kind: 'item', id: 'library', label: `${screenRow('library').emoji} Save to Library` } as const] : [];
    return takers.length && library.length ? [...takers, { kind: 'divider' }, ...library] : [...takers, ...library];
  });

  protected send(id: string): void {
    const from = originFor(this.origin(), this.screen(), screen => this.desk.origin(screen));
    if (id === 'library') this.desk.keep(this.text(), from);
    else this.desk.send(this.text(), id as TakerId, from);
  }
}

const item = (id: TakerId): MenuEntry => ({ kind: 'item', id, label: `${screenRow(id).emoji} ${screenRow(id).name}` });

/** Only a screen that takes texts has an origin of its own. */
function originFor(given: Origin | null | undefined, screen: From, own: (screen: TakerId) => Origin | null): Origin | null {
  if (given !== undefined) return given;
  const taker = TAKER_IDS.find(id => id === screen);
  return taker ? own(taker) : null;
}
