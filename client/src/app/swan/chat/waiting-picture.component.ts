/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A picture in the message box that goes along with the next question, with a cross to take it out.
 * SRP/DRY check: Pass - WaitingPictures in ChatPictures.swift.
 */
import { Component, effect, input, output, signal } from '@angular/core';
import { IconComponent } from '../kit/icon.component';
import type { NewPicture } from './new-pictures';

@Component({
  selector: 'swan-waiting-picture',
  imports: [IconComponent],
  template: `
    <img [src]="address()" [alt]="picture().name" [title]="picture().name" />
    <button type="button" [attr.aria-label]="'Remove ' + picture().name" [title]="'Remove ' + picture().name" (click)="removed.emit()"><swan-icon name="cross" [size]="9" /></button>
  `,
  styles: `
    :host { position: relative; display: block; flex: none; height: 56px; }
    img { display: block; height: 100%; min-width: 24px; max-width: 160px; object-fit: contain; border-radius: 4px; box-shadow: 0 0 0 1px var(--swan-line); }
    button { position: absolute; top: 2px; right: 2px; display: grid; place-items: center; width: 17px; height: 17px; padding: 0; border: 0; border-radius: 50%; background: var(--swan-text); color: var(--swan-panel); cursor: default; }
  `,
})
export class WaitingPictureComponent {
  readonly picture = input.required<NewPicture>();
  readonly removed = output<void>();
  protected readonly address = signal('');

  constructor() {
    effect(onCleanup => {
      const { bytes, type } = this.picture(), address = URL.createObjectURL(new Blob([bytes], { type }));
      this.address.set(address);
      onCleanup(() => URL.revokeObjectURL(address));
    });
  }
}
