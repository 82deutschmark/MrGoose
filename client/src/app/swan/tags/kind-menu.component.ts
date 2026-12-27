/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The menu of every kind of block, sorted into the four layers, for Add and Add Inside. What stands between the tags is
 *          the button's face. Ported from KindMenu in TagsView.swift.
 * SRP/DRY check: Pass - the entries only. The menu itself is kit/menu, the kinds are core/tag-kinds.ts.
 */
import { Component, input, output } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { TAG_KINDS, TAG_KIND_NAMES, TAG_LAYER_NAMES, type TagKind, type TagLayer } from '../core/tag-kinds';
import { LAYER_EMOJI, TAG_EMOJI } from '../kit/emoji';
import { MenuComponent } from '../kit/menu.component';

export const kindEntry = (kind: TagKind): MenuEntry => ({ kind: 'item', id: kind, label: `${TAG_EMOJI[kind]} ${TAG_KINDS[kind].label}` });

const ENTRIES = TAG_LAYER_NAMES.flatMap((name, index): MenuEntry[] => {
  const layer = (index + 1) as TagLayer;
  return [{ kind: 'heading', label: `${LAYER_EMOJI[layer]} ${layer}. ${name}` }, ...TAG_KIND_NAMES.filter(kind => TAG_KINDS[kind].layer === layer).map(kindEntry)];
});

@Component({
  selector: 'swan-kind-menu',
  imports: [MenuComponent],
  template: `<swan-menu [label]="label()" [help]="help()" [entries]="entries" (picked)="picked.emit($any($event))"><ng-content /></swan-menu>`,
  styles: `:host { display: inline-flex; flex: none; }`,
})
export class KindMenuComponent {
  readonly label = input.required<string>();
  readonly help = input('');
  readonly picked = output<TagKind>();
  protected readonly entries = ENTRIES;
}
