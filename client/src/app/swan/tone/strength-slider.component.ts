/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One slider of the Tone screen, from none to 100%, with its name and value above it. It says when the pointer picks it up and
 *          lets it go, because a whole drag is one Undo; the arrow keys move it without that.
 * SRP/DRY check: Pass - StrengthSlider in ToneView.swift, looks only.
 */
import { Component, input, output } from '@angular/core';
import { NameLabelComponent } from '../kit/name-label.component';

@Component({
  selector: 'swan-strength-slider',
  imports: [NameLabelComponent],
  template: `
    <label [title]="about()">
      <span class="head"><swan-name-label [emoji]="emoji()" [text]="name()" /><span class="value" aria-hidden="true">{{ strength() === 0 ? 'none' : strength() + '%' }}</span></span>
      <input #slider type="range" min="0" max="100" step="1" [attr.aria-label]="name()" [attr.aria-valuetext]="strength() + ' percent'" [disabled]="disabled()" [value]="strength()"
        (pointerdown)="pickUp()" (input)="strengthChange.emit(slider.valueAsNumber)" />
    </label>
  `,
  styles: `
    :host { display: block; }
    label { display: flex; flex-direction: column; gap: 1px; }
    .head { display: flex; justify-content: space-between; gap: 6px; }
    .value { flex: none; color: var(--swan-quiet); font-variant-numeric: tabular-nums; }
    input { width: 100%; }
  `,
})
export class StrengthSliderComponent {
  readonly emoji = input.required<string>();
  readonly name = input.required<string>();
  readonly about = input.required<string>();
  readonly strength = input.required<number>();
  readonly disabled = input(false);
  readonly strengthChange = output<number>();
  readonly pickedUp = output<void>();
  readonly letGo = output<void>();

  /** The pointer may be let go anywhere in the window. */
  protected pickUp(): void {
    if (this.disabled()) return;
    this.pickedUp.emit();
    const done = () => {
      window.removeEventListener('pointerup', done);
      window.removeEventListener('pointercancel', done);
      // The slider gives its last value after this event.
      setTimeout(() => this.letGo.emit());
    };
    window.addEventListener('pointerup', done);
    window.addEventListener('pointercancel', done);
  }
}
