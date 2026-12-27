/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One text of an attempt in a card, with its name and a Copy button. Every space and line break is kept, and Copy gives the
 *          text exactly, without its name. From CopyableText in ResultsView.swift.
 * SRP/DRY check: Pass - looks only; copying is kit/copy.ts. swan-exact-text is a box with undo and markers, more than reading needs.
 */
import { Component, input, signal } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { CardComponent } from '../kit/card.component';
import { copyText } from '../kit/copy';
import { NameLabelComponent } from '../kit/name-label.component';

@Component({
  selector: 'swan-copyable-text',
  imports: [ButtonDirective, CardComponent, NameLabelComponent],
  template: `
    <swan-card>
      <div class="head">
        <swan-name-label [emoji]="emoji()" [text]="title()" [title]="title()" />
        @if (detail()) { <span class="detail" [title]="detail()">{{ detail() }}</span> }
        @if (failed()) { <span class="failed" role="alert">Windows did not take it</span> }
        <button swanButton type="button" [attr.aria-label]="'Copy ' + title()" (click)="copy()">Copy</button>
      </div>
      <pre>{{ text() }}</pre>
    </swan-card>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .head { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
    swan-name-label { font-weight: 600; }
    .detail { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--swan-quiet); }
    .failed { color: var(--swan-problem); white-space: nowrap; }
    button { margin-left: auto; }
    pre { margin: 0; font: 11px/1.4 var(--swan-mono); font-variant-ligatures: none; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; }
  `,
})
export class CopyableTextComponent {
  readonly emoji = input.required<string>();
  readonly title = input.required<string>();
  readonly detail = input('');
  readonly text = input.required<string>();
  protected readonly failed = signal(false);

  protected async copy(): Promise<void> { this.failed.set(!await copyText(this.text())); }
}
