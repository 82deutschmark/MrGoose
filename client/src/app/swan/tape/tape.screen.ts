/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Tape screen: a transcript's form on the left and the transcript on the right, with a line between them that can be moved.
 *          Shows a row that has just been added, wherever it came from.
 * SRP/DRY check: Pass - TapeView in TapeView.swift. The state is the store's, the halves are components of their own.
 */
import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, signal } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { IconComponent } from '../kit/icon.component';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { PanelEdgeComponent } from '../kit/panel-edge.component';
import { TapeFormComponent } from './tape-form.component';
import { TapeOutputComponent } from './tape-output.component';
import { TapeRunFormComponent } from './tape-run-form.component';
import { TapeStore } from './tape.store';

const FORM = { least: 400, usual: 520 } as const;
const OUTPUT_LEAST = 380, EDGE = 7;
/** One moment for a new row to be laid out. */
const LAID_OUT_MS = 100;

@Component({
  selector: 'swan-tape-screen',
  imports: [ButtonDirective, IconComponent, PaneHeaderComponent, PanelEdgeComponent, TapeFormComponent, TapeOutputComponent, TapeRunFormComponent],
  template: `
    <swan-pane-header title="Tape">
      <button swanButton type="button" title="Make up fresh Discord numbers" [disabled]="!store.form()" (click)="store.newIds()"><swan-icon name="refresh" [size]="13" />New IDs</button>
      <button swanButton look="plain" type="button" title="Back to the preset" aria-label="Reset" (click)="store.reset()"><swan-icon name="undo" /></button>
    </swan-pane-header>
    <div class="halves">
      <div class="form" [style.width.px]="width()">
        @if (store.form()) { <swan-tape-form /> }
        @else if (store.run()) { <swan-tape-run-form /> }
        @else { <span class="spinner" role="status" aria-label="Loading"></span> }
      </div>
      <swan-panel-edge boxName="Width of the form" [size]="width()" [least]="form.least" [most]="most()" [usual]="form.usual" (sizeChange)="width.set($event)" />
      <swan-tape-output />
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
    swan-pane-header { border-bottom: 1px solid var(--swan-line); background: var(--swan-panel); }
    .halves { display: flex; flex: 1; min-height: 0; overflow: auto hidden; }
    .form { flex: 0 1 auto; min-width: 400px; padding: 8px; overflow: hidden auto; font-size: 11px; }
    swan-panel-edge { margin: 0 -3px; }
    swan-tape-output { flex: 1; min-width: 380px; }
    .spinner { display: block; width: 18px; height: 18px; margin: calc(50vh - 60px) auto 0; border: 2px solid var(--swan-line); border-top-color: var(--swan-quiet); border-radius: 50%; animation: turn .9s linear infinite; }
    @keyframes turn { to { transform: rotate(1turn); } }
    @media (prefers-reduced-motion: reduce) { .spinner { animation-duration: 4s; } }
  `,
})
export class TapeScreen {
  protected readonly store = inject(TapeStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly form = FORM;
  /** Not kept, as on the Mac. */
  protected readonly width = signal<number>(FORM.usual);
  protected readonly most = signal<number>(FORM.usual);

  constructor() {
    void this.store.start();
    const sizes = new ResizeObserver(() => this.fit());
    afterNextRender(() => sizes.observe(this.host));
    inject(DestroyRef).onDestroy(() => sizes.disconnect());

    effect(onCleanup => {
      const id = this.store.arrived(), form = this.store.form();
      if (id === null) return;
      if (form?.toolSteps.some(step => step.id === id)) this.store.stepsOpen.set(true);
      else if (form) this.store.historyOpen.set(true);
      const timer = setTimeout(() => {
        const row = [...this.host.querySelectorAll<HTMLElement>('[data-tape-row]')].find(one => one.dataset['tapeRow'] === id);
        row?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        this.store.showedArrived();
      }, LAID_OUT_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  /** The transcript keeps its least width, so the form can take only what is left. */
  private fit(): void {
    const most = Math.max(FORM.least, this.host.clientWidth - OUTPUT_LEAST - EDGE);
    this.most.set(most);
    if (this.width() > most) this.width.set(most);
  }
}
