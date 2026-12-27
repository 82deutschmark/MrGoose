/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: All scripts as tiles to pick, in groups by the direction they are read in, and the rare ones in a group of their own
 *          that stays folded until asked. While it is folded it names the rare ones that are picked, so it never hides what
 *          Respell is about to use. Ported from TileBoard, TileGroup and RareGroup in ScriptsView.swift.
 * SRP/DRY check: Pass - the groups. One tile is script-tile.component.ts, the picks are scripts.store.ts.
 */
import { Component, computed, inject } from '@angular/core';
import { EMOJI, READING_EMOJI } from '../kit/emoji';
import { IconComponent } from '../kit/icon.component';
import { kept } from '../kit/kept';
import { NameLabelComponent } from '../kit/name-label.component';
import { ScriptTileComponent } from './script-tile.component';
import { READINGS, SCRIPTS } from './scripts-table';
import { ScriptsStore } from './scripts.store';

const RARE = SCRIPTS.filter(script => script.rare);

@Component({
  selector: 'swan-script-tiles',
  imports: [IconComponent, NameLabelComponent, ScriptTileComponent],
  template: `
    @for (group of groups; track group.id) {
      <section role="group" [attr.aria-label]="group.title">
        <h3><swan-name-label [emoji]="group.emoji" [text]="group.title" /></h3>
        <div class="tiles">
          @for (script of group.scripts; track script.id) {
            <button type="button" [swanScriptTile]="script" [isPicked]="picked().has(script.id)" (click)="store.toggle(script.id)"></button>
          }
        </div>
      </section>
    }
    <section role="group" aria-label="Rare">
      <button class="fold" type="button" [class.open]="open()" [attr.aria-expanded]="open()" [title]="open() ? 'Hide the rare and ancient scripts' : 'Show the rare and ancient scripts'" (click)="open.set(!open())">
        <swan-name-label [emoji]="rareEmoji" text="Rare" /><swan-icon [name]="open() ? 'chevron-down' : 'chevron-right'" [size]="10" />
      </button>
      @if (open()) {
        <div class="tiles">
          @for (script of rare; track script.id) {
            <button type="button" [swanScriptTile]="script" [isPicked]="picked().has(script.id)" (click)="store.toggle(script.id)"></button>
          }
        </div>
      } @else {
        <p>{{ folded() }}</p>
      }
    </section>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 8px; min-width: 0; overflow: hidden auto; }
    section { display: flex; flex: none; align-items: flex-start; gap: 8px; }
    h3, .fold { display: flex; flex: none; align-items: center; gap: 6px; width: 112px; height: 44px; font-weight: 600; }
    .fold { height: 20px; padding: 0; border: 0; background: none; text-align: left; cursor: default; outline-offset: -2px; }
    .fold.open { height: 44px; }
    .tiles { display: grid; flex: 1 1 0; grid-template-columns: repeat(auto-fill, minmax(98px, 1fr)); gap: 5px; min-width: 0; }
    p { min-height: 20px; color: var(--swan-quiet); line-height: 20px; }
  `,
})
export class ScriptTilesComponent {
  protected readonly store = inject(ScriptsStore);
  protected readonly rare = RARE;
  protected readonly rareEmoji = EMOJI.rare;
  protected readonly groups = READINGS.map(({ id, title }) => ({ id, title, emoji: READING_EMOJI[id], scripts: SCRIPTS.filter(script => script.reading === id && !script.rare) }));
  protected readonly open = kept('scripts.rareOpen', false);
  protected readonly picked = computed(() => new Set(this.store.picked()));
  protected readonly folded = computed(() => {
    const chosen = RARE.filter(script => this.picked().has(script.id)).map(script => script.name);
    return `${RARE.length} scripts, ${chosen.length ? `picked: ${chosen.join(', ')}` : 'such as Cherokee and Linear B'}`;
  });
}
