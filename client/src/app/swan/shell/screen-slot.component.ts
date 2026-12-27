/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Loads one screen or panel by its row in SCREEN_LOADERS and shows it. A screen that arrives after another one was asked
 *          for is dropped. When its file cannot be loaded, it says so and offers to try again.
 * SRP/DRY check: Pass - loading one component. Which one is the Desk's or the shell's to say.
 */
import { NgComponentOutlet } from '@angular/common';
import { Component, effect, input, signal, type Type } from '@angular/core';
import type { RoutedId } from '../contracts';
import { ButtonDirective } from '../kit/button.directive';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { SCREEN_LOADERS } from './registered';

@Component({
  selector: 'swan-screen-slot',
  imports: [ButtonDirective, NgComponentOutlet, ProblemBarComponent],
  template: `
    @if (problem()) {
      <div class="failed"><swan-problem-bar [text]="problem()" /><button swanButton type="button" (click)="tries.set(tries() + 1)">Try Again</button></div>
    }
    <ng-container *ngComponentOutlet="loaded()" />
  `,
  styles: `
    :host { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); min-width: 0; min-height: 0; overflow: hidden; }
    .failed { display: flex; align-items: center; align-self: start; gap: 8px; padding: 8px; }
  `,
})
export class ScreenSlotComponent {
  readonly screen = input.required<RoutedId>();
  protected readonly loaded = signal<Type<unknown> | null>(null);
  protected readonly problem = signal<string | null>(null);
  protected readonly tries = signal(0);

  constructor() {
    effect(onCleanup => {
      const load = SCREEN_LOADERS[this.screen()];
      this.tries();
      let isWanted = true;
      onCleanup(() => { isWanted = false; });
      this.problem.set(null);
      if (!load) { this.loaded.set(null); return; }
      load().then(
        screen => { if (isWanted) this.loaded.set(screen); },
        (error: unknown) => {
          if (!isWanted) return;
          console.error('A Swan screen could not be loaded.', error);
          this.loaded.set(null);
          this.problem.set('This screen could not be loaded.');
        },
      );
    });
  }
}
