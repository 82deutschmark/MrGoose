/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Questions to the operator and right-click menus, asked from any store or component and shown by the one
 *          swan-dialog-host in the shell. Questions wait for each other; a new right-click menu takes the place of an open one.
 * SRP/DRY check: Pass - holds what is open and who waits for the answer. dialog-host.component.ts shows it.
 */
import { Injectable, computed, signal } from '@angular/core';
import type { MenuEntry, SwanDialogs } from '../contracts';

type Question = Parameters<SwanDialogs['ask']>[0];
export interface OpenQuestion { question: Question; answer: (id: string | null) => void; }
export interface OpenMenu { point: { x: number; y: number }; entries: MenuEntry[]; answer: (id: string | null) => void; }

@Injectable({ providedIn: 'root' })
export class DialogsService implements SwanDialogs {
  private readonly waiting = signal<readonly OpenQuestion[]>([]);
  private readonly shownMenu = signal<OpenMenu | null>(null);
  readonly question = computed(() => this.waiting()[0] ?? null);
  readonly menu = this.shownMenu.asReadonly();

  ask(question: Question): Promise<string | null> {
    return new Promise(resolve => {
      const open: OpenQuestion = {
        question,
        answer: id => {
          this.waiting.update(all => all.filter(one => one !== open));
          resolve(id);
        },
      };
      this.waiting.update(all => [...all, open]);
    });
  }

  menuAt(point: { x: number; y: number }, entries: MenuEntry[]): Promise<string | null> {
    this.shownMenu()?.answer(null);
    return new Promise(resolve => {
      const open: OpenMenu = {
        point, entries,
        answer: id => {
          if (this.shownMenu() === open) this.shownMenu.set(null);
          resolve(id);
        },
      };
      this.shownMenu.set(open);
    });
  }
}
