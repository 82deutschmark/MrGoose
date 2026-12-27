/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The two small sheets that copy a text exactly. For a moment they turn into a check, or into a warning when Windows did not
 *          take the text.
 * SRP/DRY check: Pass - looks only; kit/copy.ts does the copying.
 */
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { copyText } from '../kit/copy';
import { IconComponent } from '../kit/icon.component';

@Component({
  selector: 'swan-copy-button',
  imports: [ButtonDirective, IconComponent],
  template: `<button swanButton look="plain" type="button" aria-label="Copy" [title]="words()" (click)="copy()"><swan-icon [name]="icon()" [size]="12" /></button>`,
  styles: `:host { display: inline-flex; flex: none; }`,
})
export class CopyButtonComponent {
  readonly text = input.required<string>();
  readonly help = input('Copy');
  private readonly state = signal<'ready' | 'copied' | 'refused'>('ready');
  private timer: ReturnType<typeof setTimeout> | undefined;
  protected readonly icon = computed(() => ({ ready: 'copy', copied: 'check', refused: 'warning' } as const)[this.state()]);
  protected readonly words = computed(() => ({ ready: this.help(), copied: 'Copied', refused: 'Windows did not take the text. Another program may be holding the clipboard. Try again.' })[this.state()]);

  constructor() { inject(DestroyRef).onDestroy(() => clearTimeout(this.timer)); }

  protected async copy(): Promise<void> {
    this.state.set(await copyText(this.text()) ? 'copied' : 'refused');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.state.set('ready'), 1500);
  }
}
