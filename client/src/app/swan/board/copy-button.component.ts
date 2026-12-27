/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The button that copies a result and says "Copied" for a moment. In a narrow pane its word becomes a symbol, so nothing in
 *          the pane's header is cut off. Used by Transform, Mix and Tone, whose panes are the container named "pane".
 * SRP/DRY check: Pass - the same button of three Swift views, once. The clipboard is kit/copy.ts.
 */
import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { copyText } from '../kit/copy';
import { IconComponent } from '../kit/icon.component';

const SAID_FOR = 1200;

@Component({
  selector: 'swan-copy-button',
  imports: [ButtonDirective, IconComponent],
  host: { '[class.crowded]': 'crowded()' },
  template: `
    <button swanButton look="prominent" type="button" [disabled]="!text()" [title]="help()" [attr.aria-label]="copied() ? 'Copied' : 'Copy'" (click)="copy()">
      <span class="word">{{ copied() ? 'Copied' : 'Copy' }}</span><swan-icon class="symbol" [name]="copied() ? 'check' : 'copy'" [size]="12" />
    </button>
  `,
  styles: `
    :host { display: inline-flex; flex: none; }
    .symbol { display: none; }
    @container pane (width < 340px) { .word { display: none; } .symbol { display: inline-flex; } }
    @container pane (width < 560px) { :host(.crowded) .word { display: none; } :host(.crowded) .symbol { display: inline-flex; } }
  `,
})
export class CopyButtonComponent {
  /** Nothing to copy when empty. */
  readonly text = input.required<string>();
  readonly help = input.required<string>();
  /** More buttons than usual stand beside it. */
  readonly crowded = input(false);
  protected readonly copied = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() { inject(DestroyRef).onDestroy(() => clearTimeout(this.timer)); }

  protected async copy(): Promise<void> {
    if (!await copyText(this.text())) return;
    this.copied.set(true);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.copied.set(false), SAID_FOR);
  }
}
