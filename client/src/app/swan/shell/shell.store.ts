/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What the shell offers the screens: the Set Up panel, the way back to the standard layout, and shortcuts. It listens
 *          for keys once, for the whole window. A screen's own rows go before the shell's, the newest first.
 *          Ctrl+R and Ctrl+Shift+R belong to the Arena screen; elsewhere they are swallowed, or they would load the app again.
 *          No shortcut here sends anything.
 * SRP/DRY check: Pass - the menu commands of SwanSingerApp.swift. Matching a press with a row is key-rows.ts.
 */
import { DestroyRef, Injectable, Injector, inject, signal } from '@angular/core';
import type { Answer, Done, KeyRow, SwanShell } from '../contracts';
import { SCREENS } from '../desk/screens';
import { SWAN_ARENA, SWAN_BRIDGE, SWAN_DESK, SWAN_DIALOGS } from '../desk/tokens';
import { kept } from '../kit/kept';
import { isInText, matches, rowOf } from './key-rows';
import { SCREEN_LOADERS } from './registered';

@Injectable({ providedIn: 'root' })
export class ShellStore implements SwanShell {
  private readonly injector = inject(Injector);
  private readonly bridge = inject(SWAN_BRIDGE);
  private readonly dialogs = inject(SWAN_DIALOGS);
  private readonly shownPanel = signal<'setUp' | null>(null);
  readonly panel = this.shownPanel.asReadonly();
  /** Whether Set Up was ever open, so it opens by itself only for a new person. */
  private readonly setUpSeen = kept('shell.setUpSeen', false);
  readonly wasSetUpSeen = (): boolean => this.setUpSeen();

  private readonly own: KeyRow[] = [
    ...SCREENS.filter(screen => SCREEN_LOADERS[screen.id]).map(screen => rowOf(screen.shortcut, () => this.injector.get(SWAN_DESK).show(screen.id))),
    ...(SCREEN_LOADERS.arena ? [rowOf('Ctrl+J', () => this.askAModel())] : []),
    rowOf('Ctrl+R', () => undefined),
    rowOf('Ctrl+Shift+R', () => undefined),
  ];
  private readonly bound: KeyRow[][] = [];

  constructor() {
    const press = (event: KeyboardEvent) => this.press(event);
    // On the way up, so an open menu or a box has the first say.
    window.addEventListener('keydown', press);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('keydown', press));
  }

  openPanel(panel: 'setUp'): void {
    this.setUpSeen.set(true);
    this.shownPanel.set(panel);
  }
  closePanel(): void { this.shownPanel.set(null); }

  async leaveLayout(): Promise<Answer<Done>> {
    const saved = await this.injector.get(SWAN_DESK).save();
    // The page loads again after this, and what is not on disk would be gone.
    if ('problem' in saved && await this.dialogs.ask({
      title: 'Not everything is saved.', text: `${saved.problem} Your last changes would be lost.`,
      buttons: [{ id: 'stay', label: 'Stay Here' }, { id: 'leave', label: 'Leave Anyway', danger: true }],
    }) !== 'leave') return { problem: saved.problem, code: 'cancelled' };
    const answer = await this.bridge.layout.set({ swan: false });
    if ('problem' in answer) return answer;
    location.reload();
    return { done: true };
  }

  keys(rows: KeyRow[]): () => void {
    this.bound.unshift(rows);
    return () => {
      const at = this.bound.indexOf(rows);
      if (at !== -1) this.bound.splice(at, 1);
    };
  }

  private press(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing) return;
    // Under a question or the Set Up panel nothing changes, but Ctrl+R must not load the app again there either.
    const isCovered = document.querySelector('dialog[open]') !== null;
    const inText = isInText(event.target);
    const row = [...this.bound.flat(), ...this.own].find(one => (one.inText || !inText) && matches(one, event));
    if (!row) return;
    event.preventDefault();
    if (!isCovered) row.run();
  }

  /** The Arena opens or shuts the drawer by what it sees on the screen, so it is asked before its screen is shown. */
  private askAModel(): void {
    const arena = this.injector.get(SWAN_ARENA);
    if (!arena.front().challenge()) return;
    arena.toggleDrawer();
    this.injector.get(SWAN_DESK).show('arena');
  }
}
