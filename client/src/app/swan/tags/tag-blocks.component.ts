/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: The left pane of Tags: the model family with its note, Past, Examples and Add, and under them every block as a row,
 *          each level a little further in. Ported from TagsBar and the list in TagsView.swift.
 * SRP/DRY check: Pass - the bar and the list. One row is tag-row.component.ts, the Add menu is kind-menu.component.ts.
 */
import { Component, computed, inject } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { TAG_APIS } from '../core/tag-apis';
import { tagExamples } from '../core/tag-examples';
import { TOKEN_FAMILIES } from '../core/token-families';
import { familyEmoji } from '../kit/emoji';
import { MenuComponent } from '../kit/menu.component';
import { PastButtonComponent } from '../past/past-button.component';
import { PastStripComponent } from '../past/past-strip.component';
import { KindMenuComponent } from './kind-menu.component';
import { TagRowComponent } from './tag-row.component';
import { TagsStore } from './tags.store';

const FAMILIES = [...TOKEN_FAMILIES, ...TAG_APIS].map(({ id, name }) => ({ id, label: `${familyEmoji(id)} ${name}` }));

@Component({
  selector: 'swan-tag-blocks',
  imports: [KindMenuComponent, MenuComponent, PastButtonComponent, PastStripComponent, TagRowComponent],
  template: `
    <div class="bar">
      <swan-menu class="family" label="Model family" help="The model family whose markers are used" [entries]="families()" (picked)="store.chooseFamily($event)"><span class="name">{{ family() }}</span></swan-menu>
      <span class="space"></span>
      <swan-past-button screen="tags" />
      <swan-menu [entries]="examples" (picked)="useExample($event)">Examples</swan-menu>
      <swan-kind-menu label="Add" (picked)="store.add($event)">Add</swan-kind-menu>
    </div>
    @if (store.note()) { <p>{{ store.note() }}</p> }
    <div class="line"></div>
    <swan-past-strip screen="tags" />
    <div class="rows">
      @for (row of store.rows(); track row.block.id) {
        <swan-tag-row [block]="row.block" [distance]="store.output().distance.get(row.block.id)" [style.margin-left.px]="row.depth * 14" />
      }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0; container: tag-blocks / inline-size; background: var(--swan-ground); }
    .bar { display: flex; flex: none; align-items: center; gap: 6px; height: 30px; padding: 0 8px; }
    .family { flex: 0 1 auto; max-width: 220px; }
    .name { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    .space { flex: 1; }
    p { flex: none; padding: 0 8px 6px; color: var(--swan-quiet); font-size: 11px; }
    .line { flex: none; height: 1px; background: var(--swan-line); }
    .rows { display: flex; flex: 1 1 0; flex-direction: column; gap: 5px; min-height: 0; padding: 8px; overflow: hidden auto; }
    swan-tag-row { flex: none; }
  `,
})
export class TagBlocksComponent {
  protected readonly store = inject(TagsStore);
  protected readonly family = computed(() => FAMILIES.find(one => one.id === this.store.chosen())?.label ?? '');
  protected readonly families = computed<MenuEntry[]>(() => {
    const items = FAMILIES.map((one): MenuEntry => ({ kind: 'item', ...one, ticked: one.id === this.store.chosen() }));
    return [...items.slice(0, -TAG_APIS.length), { kind: 'divider' }, ...items.slice(-TAG_APIS.length)];
  });
  protected readonly examples = tagExamples().map(({ name }): MenuEntry => ({ kind: 'item', id: name, label: name }));

  protected useExample(name: string): void {
    const example = tagExamples().find(one => one.name === name);
    if (example) this.store.replaceAll(example.blocks);
  }
}
