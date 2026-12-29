/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: One block on Tags: its kind in the colour of its layer, its name, how far back it lies, whether its markers are only
 *          typed, the menus that add, wrap, move and remove, and its text. Ported from TagRow and TagRowButtons in
 *          TagsView.swift.
 * SRP/DRY check: Pass - shows one block and passes changes on. The store and block-tree.ts change it.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { TAG_KINDS, TAG_KIND_NAMES, type TagBlock, type TagKind } from '../core/tag-kinds';
import { TAG_EMOJI } from '../kit/emoji';
import { GrowingTextComponent } from '../kit/growing-text.component';
import { IconComponent } from '../kit/icon.component';
import { MenuComponent } from '../kit/menu.component';
import { NameLabelComponent } from '../kit/name-label.component';
import { KindMenuComponent, kindEntry } from './kind-menu.component';
import { TagsStore } from './tags.store';

/** Nearer to the end than this is not worth saying. */
const FAR = 50;
const COLOURS = { 1: 'var(--swan-token)', 2: 'var(--swan-trained)', 3: 'var(--swan-pending)', 4: 'var(--swan-held)' } as const;
const MORE: MenuEntry[] = [
  { kind: 'group', label: 'Wrap In', entries: TAG_KIND_NAMES.filter(kind => kind !== 'text').map(kindEntry) },
  { kind: 'item', id: 'up', label: 'Move Up' }, { kind: 'item', id: 'down', label: 'Move Down' }, { kind: 'item', id: 'remove', label: 'Remove', danger: true },
];

@Component({
  selector: 'swan-tag-row',
  imports: [GrowingTextComponent, IconComponent, KindMenuComponent, MenuComponent, NameLabelComponent],
  host: { '[style.--layer]': 'colour()', role: 'group', '[attr.aria-label]': 'facts().label' },
  template: `
    <div class="head" [class.tall]="hasLines()">
      <swan-name-label class="kind" [title]="facts().about ?? ''" [emoji]="emoji()" [text]="facts().label" />
      @if (facts().nameLabel; as label) {
        <!-- No input: a header or a "From" can have several lines, and an input would run them together. -->
        <swan-growing-text class="name" [boxName]="label" [placeholder]="label" [title]="label" [singleLine]="true" [text]="block().name" [least]="20" [most]="120" (textChange)="store.change(block().id, { name: $event })" />
      }
      <span class="space"></span>
      @if (back(); as back) { <span class="back" title="About how many tokens lie between this opening marker and the end of the text">{{ back }} back</span> }
      @if (facts().layer <= 2) {
        <label class="typed" title="Write the markers as ordinary characters instead of real tokens">
          <input #typed type="checkbox" [checked]="block().typed" (change)="store.change(block().id, { typed: typed.checked })" />Typed</label>
      }
      <swan-kind-menu label="Add Inside" help="Add Inside" (picked)="store.addInside(block().id, $event)"><span class="words">Add Inside</span><swan-icon class="sign" name="plus" [size]="11" /></swan-kind-menu>
      <swan-menu class="plain" label="More" help="More" [entries]="more" (picked)="act($event)"><swan-icon name="more" /></swan-menu>
    </div>
    <swan-growing-text [boxName]="facts().label + ', text'" [text]="block().text" [least]="23" [most]="160" (textChange)="store.change(block().id, { text: $event })" />
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: 6px; border-radius: 6px; background: color-mix(in srgb, var(--layer) 8%, transparent); font-size: 11px; }
    .head { display: flex; align-items: center; gap: 6px; min-width: 0; }
    /* The name box gives way first, the kind only in a deep block of a narrow pane. */
    .kind { flex: 0 1 auto; min-width: 22px; color: var(--layer); font-weight: 500; }
    .name { flex: 0 100 170px; min-width: 40px; }
    /* A name of several lines gets a line of its own below the rest. */
    .tall { flex-wrap: wrap; }
    .tall .name { flex: 1 0 100%; order: 1; }
    .space { flex: 1 1 0; }
    .back { flex: none; color: var(--swan-quiet); font-variant-numeric: tabular-nums; white-space: nowrap; }
    .typed { display: inline-flex; flex: none; align-items: center; gap: 4px; }
    .sign { display: none; }
    @container tag-blocks (width < 500px) {
      .words { display: none; }
      .sign { display: inline-flex; }
    }
  `,
})
export class TagRowComponent {
  readonly block = input.required<TagBlock>();
  readonly distance = input<number>();
  protected readonly store = inject(TagsStore);
  protected readonly more = MORE;

  protected readonly facts = computed(() => TAG_KINDS[this.block().kind]);
  protected readonly hasLines = computed(() => this.block().name.includes('\n'));
  protected readonly emoji = computed(() => TAG_EMOJI[this.block().kind]);
  protected readonly colour = computed(() => COLOURS[this.facts().layer]);
  protected readonly back = computed(() => { const distance = this.distance() ?? 0; return distance >= FAR ? distance.toLocaleString('en-US') : ''; });

  /** Everything in the menu that is not one of the three below is a kind to wrap in. */
  protected act(id: string): void {
    const block = this.block().id;
    if (id === 'up') this.store.move(block, -1);
    else if (id === 'down') this.store.move(block, 1);
    else if (id === 'remove') this.store.remove(block);
    else this.store.wrap(block, id as TagKind);
  }
}
