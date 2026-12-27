/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A picture that was sent with a question. A click opens it in the computer's own viewer. One whose file is gone says so.
 * SRP/DRY check: Pass - SentPictures in ChatPictures.swift. The bytes come from electron/swan/pictures.cjs.
 */
import { Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import type { ChatPicture } from '../contracts';
import { SWAN_BRIDGE } from '../desk/tokens';

@Component({
  selector: 'swan-sent-picture',
  template: `
    @if (isGone()) { <span class="gone">Picture gone</span> }
    @else if (address(); as source) { <button type="button" [title]="problem() || picture().name" (click)="open()"><img [src]="source" [alt]="picture().name" /></button> }
    @else { <span class="gone" aria-hidden="true"></span> }
  `,
  styles: `
    :host { display: block; flex: none; height: 110px; }
    button { height: 100%; padding: 0; border: 0; border-radius: 5px; background: none; cursor: default; }
    img { display: block; height: 100%; max-width: 320px; object-fit: contain; border-radius: 5px; box-shadow: 0 0 0 1px var(--swan-line); }
    .gone { display: grid; place-items: center; width: 110px; height: 100%; border-radius: 5px; background: var(--swan-chip); color: var(--swan-quiet); }
  `,
})
export class SentPictureComponent {
  readonly picture = input.required<ChatPicture>();
  private readonly pictures = inject(SWAN_BRIDGE).pictures;
  protected readonly address = signal<string | null>(null);
  protected readonly isGone = signal(false);
  protected readonly problem = signal('');
  private isLeft = false;

  constructor() {
    effect(() => void this.load(this.picture().file));
    inject(DestroyRef).onDestroy(() => { this.isLeft = true; this.letGo(); });
  }

  private async load(file: string): Promise<void> {
    const answer = await this.pictures.read({ file });
    if (this.isLeft || this.picture().file !== file) return;
    this.letGo();
    this.isGone.set('problem' in answer);
    this.address.set('problem' in answer ? null : URL.createObjectURL(new Blob([new Uint8Array(answer.bytes)], { type: answer.type })));
  }
  private letGo(): void { const address = this.address(); if (address) URL.revokeObjectURL(address); }

  protected async open(): Promise<void> {
    const answer = await this.pictures.open({ file: this.picture().file });
    this.problem.set('problem' in answer ? answer.problem : '');
  }
}
