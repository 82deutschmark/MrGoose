/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A small panel under a button, moved so that it stays in the window. It gets the keyboard when it opens and gives it back
 *          to the button when it closes. Escape and a click outside ask the parent to close it; the parent holds `open`.
 *          Its content is made with the parent, so a parent whose content does work puts it in an @if of its own.
 * SRP/DRY check: Pass - showing, placing and closing. Where it goes is floating.ts.
 */
import { Component, ElementRef, effect, input, output, viewChild } from '@angular/core';
import { placeUnder, windowSize } from './floating';
import { reachable } from './typing';

@Component({
  selector: 'swan-popover',
  host: { '(document:pointerdown)': 'outside($event)', '(document:keydown.escape)': 'escape($event)', '(window:resize)': 'place()' },
  template: `
    @if (open()) {
      <div #panel class="panel" popover="manual" role="dialog" tabindex="-1" [style.width.px]="width()" [style.height.px]="height() ?? null" (keydown.escape)="escape($event)"><ng-content /></div>
    }
  `,
  styles: `
    :host { display: contents; }
    .panel { position: fixed; inset: auto; box-sizing: border-box; max-width: calc(100vw - 12px); max-height: calc(100vh - 12px); margin: 0; padding: 0; overflow: auto; border: 0; border-radius: 8px;
      outline: none; background: var(--swan-panel); box-shadow: var(--swan-float); color: var(--swan-text); font: 12px/1.35 var(--swan-sans); text-align: left; white-space: normal; }
  `,
})
export class PopoverComponent {
  readonly open = input.required<boolean>();
  readonly anchor = input.required<HTMLElement>();
  readonly width = input.required<number>();
  readonly height = input<number>();
  readonly openChange = output<boolean>();

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  constructor() {
    effect(onCleanup => {
      const panel = this.panel()?.nativeElement;
      if (!panel) return;
      panel.showPopover();
      this.place();
      const [first] = reachable(panel);
      (first ?? panel).focus({ preventScroll: true });
      if (first instanceof HTMLInputElement) first.select();
      // Its content can grow, such as when a problem appears in it.
      const watcher = new ResizeObserver(() => this.place());
      watcher.observe(panel);
      onCleanup(() => {
        watcher.disconnect();
        // Once the panel is gone from the page.
        setTimeout(() => this.returnKeys());
      });
    });
  }

  protected place(): void {
    const panel = this.panel()?.nativeElement;
    if (!panel) return;
    const { left, top } = placeUnder(this.anchor().getBoundingClientRect(), { width: panel.offsetWidth, height: panel.offsetHeight }, windowSize());
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }

  protected escape(event: Event): void {
    if (!this.open() || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    this.openChange.emit(false);
  }

  /** The button that opened it closes it by itself. Questions and right-click menus lie over it and are not outside. */
  protected outside(event: Event): void {
    const panel = this.panel()?.nativeElement;
    if (!panel) return;
    const path = event.composedPath();
    const isOver = path.some(one => one instanceof Element && one.localName === 'swan-dialog-host');
    if (!isOver && !path.includes(panel) && !path.includes(this.anchor())) this.openChange.emit(false);
  }

  /** Only when the keyboard went nowhere, so a click into another box keeps it there. */
  private returnKeys(): void {
    if (document.activeElement && document.activeElement !== document.body) return;
    const anchor = this.anchor();
    (anchor.matches('button') ? anchor : anchor.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }
}
