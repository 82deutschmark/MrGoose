/*
 * Author: Claude Opus 5.6; a few words changed in place (put) by Claude Mythos 5.2
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: An exact text box as tall as its text, from `least` pixels up to `most`, where it scrolls instead. One that begins
 *          lower than 32 is a field in a form: smaller letters and half the space above and below, as on Tags and Tape.
 *          In a single-line box Return goes to the next box while nobody listens to `enter`, and Alt+Return begins a line.
 *          The frame can be changed from outside with --swan-box-border and --swan-box-radius. put() reaches the box inside.
 * SRP/DRY check: Pass - GrowingBox (ArenaWrite.swift) and GrowingText (TagsView.swift) in one, around exact-text.
 */
import { Component, computed, input, output, viewChild } from '@angular/core';
import { outputFromObservable } from '@angular/core/rxjs-interop';
import { Subject } from 'rxjs';
import { ExactTextComponent } from './exact-text.component';
import type { TextEdit } from './text-places';

@Component({
  selector: 'swan-growing-text',
  imports: [ExactTextComponent],
  host: { '[class.low]': 'isLow()', '[style.min-height.px]': 'least()', '(focusin)': 'focused.emit()', '(focusout)': 'left.emit()' },
  template: `
    <swan-exact-text [text]="text()" [boxName]="boxName()" [editable]="editable()" [font]="font()" [singleLine]="singleLine()" [placeholder]="placeholder()"
      [tallest]="most()" [returnIsHeard]="enters.observed" [filesAreHeard]="fileDrops.observed" (textChange)="textChange.emit($event)" (enter)="enters.next()" (files)="fileDrops.next($event)" />
  `,
  styles: `
    :host { display: grid; flex: none; width: 100%; min-width: 0; overflow: hidden; border: var(--swan-box-border, 1px solid var(--swan-line)); border-radius: var(--swan-box-radius, 5px); background: var(--swan-text-box); }
    :host(.low) { --swan-box-size: 12px; --swan-box-pad: 3px; }
  `,
})
export class GrowingTextComponent {
  readonly text = input.required<string>();
  readonly boxName = input.required<string>();
  readonly least = input.required<number>();
  readonly most = input(320);
  readonly editable = input(true);
  readonly font = input<'mono' | 'plain'>('mono');
  readonly singleLine = input(false);
  readonly placeholder = input('');

  readonly textChange = output<string>();
  readonly focused = output<void>();
  readonly left = output<void>();
  protected readonly enters = new Subject<void>();
  readonly enter = outputFromObservable(this.enters);
  /** Files dropped on it. While nobody listens, their names are typed, as in any box. */
  protected readonly fileDrops = new Subject<File[]>();
  readonly files = outputFromObservable(this.fileDrops);

  protected readonly isLow = computed(() => this.least() < 32);
  private readonly box = viewChild.required(ExactTextComponent);

  /** Other words in some places of the text, as if typed. False when the box did not take it. See ExactTextComponent.put. */
  put(edits: readonly TextEdit[]): boolean { return this.box().put(edits); }
}
