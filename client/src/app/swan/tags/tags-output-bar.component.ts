/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: The bar over the finished text on Tags: Text or Tokens, Save for Training, Send To, Put Back and Copy. The words of the
 *          save button give way to a symbol when Put Back leaves too little room for them. Ported from TagsOutputBar and
 *          SaveButton in TagsView.swift.
 * SRP/DRY check: Pass - buttons, and measuring whether the words fit. Files and texts are the store's.
 */
import { Component, ElementRef, afterNextRender, DestroyRef, inject, model, signal, viewChild } from '@angular/core';
import type { Segment } from '../contracts';
import { PutBackComponent } from '../desk/put-back.component';
import { SendMenuComponent } from '../desk/send-menu.component';
import { ButtonDirective } from '../kit/button.directive';
import { copyText } from '../kit/copy';
import { IconComponent } from '../kit/icon.component';
import { SegmentsComponent } from '../kit/segments.component';
import { TagsStore } from './tags.store';

const VIEWS: Segment[] = [{ id: 'text', label: 'Text' }, { id: 'tokens', label: 'Tokens' }];
/** Side padding of the bar and the two gaps between its three parts. */
const AROUND = 2 * 8 + 2 * 6;
/** Padding and border of the save button. */
const BUTTON = 2 * 9;

@Component({
  selector: 'swan-tags-output-bar',
  imports: [ButtonDirective, IconComponent, PutBackComponent, SegmentsComponent, SendMenuComponent],
  template: `
    <swan-segments #views boxName="View" [segments]="segments" [value]="view()" (valueChange)="view.set($any($event))" />
    <button class="save" swanButton type="button" aria-label="Save for Training…" [disabled]="store.api() !== null" (click)="store.saveForTraining()"
      title="Save for training: a file that gives each real token as its number and everything else as text">
      @if (isShort()) { <swan-icon name="save" /> } @else { Save for Training… }
    </button>
    <span #others class="others">
      <swan-send-menu screen="tags" [text]="store.output().text" />
      <swan-put-back screen="tags" [text]="store.output().text" />
      <button swanButton look="prominent" type="button" title="Copies characters. Whether they become real tokens is up to whatever you paste them into." (click)="copy()">Copy</button>
    </span>
    <span #words class="words" aria-hidden="true">Save for Training…</span>
  `,
  styles: `
    :host { position: relative; display: flex; flex: none; align-items: center; gap: 6px; height: 31px; min-width: 0; padding: 0 8px; overflow: hidden; border-bottom: 1px solid var(--swan-line); }
    .save { margin-left: auto; }
    .others { display: inline-flex; flex: none; align-items: center; gap: 6px; }
    /* Never seen, only measured. */
    .words { position: absolute; visibility: hidden; font: 12px/1 var(--swan-sans); white-space: nowrap; }
  `,
})
export class TagsOutputBarComponent {
  readonly view = model.required<'text' | 'tokens'>();
  protected readonly store = inject(TagsStore);
  protected readonly segments = VIEWS;
  protected readonly isShort = signal(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly views = viewChild.required('views', { read: ElementRef<HTMLElement> });
  private readonly others = viewChild.required<ElementRef<HTMLElement>>('others');
  private readonly words = viewChild.required<ElementRef<HTMLElement>>('words');

  constructor() {
    const watcher = new ResizeObserver(() => this.measure());
    afterNextRender(() => { for (const element of [this.host, ...this.parts()]) watcher.observe(element); });
    inject(DestroyRef).onDestroy(() => watcher.disconnect());
  }

  private parts(): HTMLElement[] { return [this.views(), this.others(), this.words()].map(one => one.nativeElement as HTMLElement); }

  private measure(): void {
    const needed = this.parts().reduce((sum, part) => sum + part.offsetWidth, AROUND + BUTTON);
    this.isShort.set(needed > this.host.clientWidth);
  }

  protected async copy(): Promise<void> {
    if (!await copyText(this.store.output().text)) this.store.say('Windows refused the clipboard. Try again.');
  }
}
