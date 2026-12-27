/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One text of both attempts next to each other with what differs marked, or one line when both are the same.
 * SRP/DRY check: Pass - BoxCard in CompareView.swift. The stretches are marked-text.ts.
 */
import { Component, computed, input, signal } from '@angular/core';
import { ButtonDirective } from '../kit/button.directive';
import { CardComponent } from '../kit/card.component';
import { NameLabelComponent } from '../kit/name-label.component';
import type { ComparedBox } from './comparison';
import { stretchesOf } from './marked-text';

@Component({
  selector: 'swan-compared-box',
  imports: [ButtonDirective, CardComponent, NameLabelComponent],
  template: `
    <swan-card>
      <div class="head">
        <h3 [title]="box().name"><swan-name-label [emoji]="emoji()" [text]="name()" /></h3>
        <span class="state" [class.lit]="!box().isSame" [title]="box().state">{{ box().state }}</span>
        @if (box().alsoIn.length) { <span class="state">also in {{ box().alsoIn.join(', ') }}</span> }
        @if (box().isSame) { <button swanButton type="button" [attr.aria-expanded]="isOpen()" (click)="isOpen.set(!isOpen())">{{ isOpen() ? 'Hide Text' : 'Show Text' }}</button> }
      </div>
      @if (!box().isSame) {
        <div class="pair">
          @for (side of sides(); track side.name) {
            <div class="side"><span class="which">{{ side.name }}</span>
              @if (side.stretches; as stretches) { <div class="text" [class]="side.kind">@for (one of stretches; track $index) {<span [class]="one.kind">{{ one.text }}</span>}</div> } @else { <span class="none">Not there</span> }
            </div>
          }
        </div>
      } @else if (isOpen()) { <div class="text">{{ box().first }}</div> }
    </swan-card>
  `,
  styles: `
    :host { display: block; }
    .head { display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 20px; }
    h3 { flex: 0 1 auto; min-width: 60px; }
    .state { min-width: 0; overflow: hidden; color: var(--swan-quiet); text-overflow: ellipsis; white-space: nowrap; }
    .lit { color: var(--swan-lit); }
    .head button { margin-left: auto; }
    .pair { margin-top: 6px; }
    .none { color: var(--swan-quiet); }
    .text { font-family: var(--swan-mono); white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; }
    .head + .text { margin-top: 6px; }
    .fold { color: var(--swan-quiet); }
    .left .changed { background: color-mix(in srgb, var(--swan-lit) 22%, transparent); text-decoration: line-through; }
    .right .changed { background: color-mix(in srgb, var(--swan-trained) 22%, transparent); text-decoration: underline; }
  `,
  styleUrl: './pair.css',
})
export class ComparedBoxComponent {
  readonly box = input.required<ComparedBox>();
  readonly emoji = input.required<string>();
  /** Also the long stretches that are the same in both. */
  readonly isWhole = input.required<boolean>();
  protected readonly isOpen = signal(false);

  protected readonly name = computed(() => { const { name } = this.box(); return name.charAt(0).toUpperCase() + name.slice(1); });
  protected readonly sides = computed(() => {
    const box = this.box(), isWhole = this.isWhole();
    return [
      { name: 'First', kind: 'left', stretches: box.first === null ? null : stretchesOf(box, 'left', isWhole) },
      { name: 'Second', kind: 'right', stretches: box.second === null ? null : stretchesOf(box, 'right', isWhole) },
    ];
  });
}
