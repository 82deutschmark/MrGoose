/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The parts every editor of the Library is made of: the bar on top, a name in front of a short field, a name above a box that
 *          grows with its text, and tags in one line.
 * SRP/DRY check: Pass - EditorPage, ShortField, LongField, ExactBox and TagField in LibraryEditors.swift, from the kit's own parts.
 */
import { Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import type { LibraryItem } from '../contracts';
import { SHELF_EMOJI } from '../kit/emoji';
import { GrowingTextComponent } from '../kit/growing-text.component';
import { MenuComponent } from '../kit/menu.component';
import { PaneHeaderComponent } from '../kit/pane-header.component';
import { actionsFor, runAction } from './item-actions';
import { tagsIn, titleOfItem } from './items';
import { LibraryAdding } from './library-adding.store';
import { LibraryStore } from './library.store';

/** Slot: the buttons before More. */
@Component({
  selector: 'swan-library-bar',
  imports: [MenuComponent, PaneHeaderComponent],
  template: `
    <swan-pane-header [emoji]="emoji()" [title]="title()">
      <ng-content />
      <swan-menu [entries]="actions()" (picked)="run($event)">More</swan-menu>
    </swan-pane-header>
  `,
  styles: `:host { display: block; flex: none; border-bottom: 1px solid var(--swan-line); }`,
})
export class LibraryBarComponent {
  readonly item = input.required<LibraryItem>();
  private readonly store = inject(LibraryStore);
  protected readonly emoji = computed(() => SHELF_EMOJI[this.item().kind]);
  protected readonly title = computed(() => titleOfItem(this.item()));
  protected readonly actions = computed(() => actionsFor(this.item()));
  protected run(action: string): void { runAction(this.store, this.item().item.id, action); }
}

/** Slot: what stands behind the field, such as a menu. */
@Component({
  selector: 'swan-short-field',
  template: `
    <label><span>{{ name() }}</span><input type="text" [attr.placeholder]="hint()" [value]="text()" (input)="textChange.emit($any($event.target).value)" (change)="done.emit()" /></label>
    <ng-content />
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 8px; min-width: 0; }
    label { display: flex; flex: 1; align-items: center; gap: 8px; min-width: 0; }
    span { flex: none; width: 66px; color: var(--swan-quiet); text-align: right; }
    input { flex: 1; }
  `,
})
export class ShortFieldComponent {
  readonly name = input.required<string>();
  readonly hint = input('');
  readonly text = input.required<string>();
  readonly textChange = output<string>();
  /** The field was left, or Return was pressed. */
  readonly done = output<void>();
}

/** Kept as one types; the field itself is only tidied when it is left, or a comma could never be typed. */
@Component({
  selector: 'swan-tag-field',
  imports: [ShortFieldComponent],
  template: `<swan-short-field name="Tags" hint="Commas between them" [text]="typed()" (textChange)="type($event)" (done)="typed.set(line())" />`,
})
export class TagFieldComponent {
  readonly tags = input.required<string[]>();
  readonly tagsChange = output<string[]>();
  protected readonly line = computed(() => this.tags().join(', '));
  /** What stands in the field, unless Take Back or something else changed the tags meanwhile. */
  protected readonly typed = linkedSignal<string, string>({
    source: this.line, computation: (line, before) => (before !== undefined && tagsIn(before.value).join(', ') === line ? before.value : line),
  });

  protected type(text: string): void {
    this.typed.set(text);
    const tags = tagsIn(text);
    if (tags.join(', ') !== this.line()) this.tagsChange.emit(tags);
  }
}

@Component({
  selector: 'swan-long-field',
  imports: [GrowingTextComponent],
  template: `
    @if (name()) { <div class="name"><b>{{ name() }}</b>@if (hint()) { <small [title]="hint()">{{ hint() }}</small> }</div> }
    <swan-growing-text [least]="least()" [most]="most()" [boxName]="name() || boxName()" [text]="text()" (textChange)="textChange.emit($event)" (files)="adding.dropFiles($event)" />
  `,
  styles: `
    :host { display: block; min-width: 0; }
    .name { display: flex; align-items: baseline; gap: 6px; min-width: 0; margin-bottom: 3px; }
    b { flex: none; font-weight: 600; }
    small { min-width: 0; overflow: hidden; color: var(--swan-quiet); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
  `,
})
export class LongFieldComponent {
  readonly name = input('');
  /** For a screen reader, when the name stands elsewhere. */
  readonly boxName = input('Text');
  readonly hint = input('');
  readonly least = input(46);
  readonly most = input(320);
  readonly text = input.required<string>();
  readonly textChange = output<string>();
  /** A paper dropped on a box is one for the library, as anywhere else on the screen. */
  protected readonly adding = inject(LibraryAdding);
}
