/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Mix screen, top to bottom: the two rows that say what the next click changes, your message beside the mixed text, the
 *          filter with its readout, and the board of names. Words are picked in the message, by a click or by selecting several.
 * SRP/DRY check: Pass - MixView.swift, layout only; state is mix.store.ts, the rows are mix-bar, the names are board/.
 */
import { Component, DestroyRef, computed, inject, viewChild } from '@angular/core';
import type { MenuEntry, TextPick } from '../contracts';
import { sizeFor } from '../board/board-layout';
import { boardPointer } from '../board/board-owner';
import { BoardComponent } from '../board/board.component';
import { BoardStore } from '../board/board.store';
import { CopyButtonComponent } from '../board/copy-button.component';
import { elementSize } from '../board/element-size';
import { FilterRowComponent, type ShownSetting } from '../board/filter-row.component';
import { undoEntries, undoKeys } from '../board/screen-undo';
import { sizeEntries, sizeOfEntry } from '../board/size-entries';
import { PutBackComponent } from '../desk/put-back.component';
import { SendMenuComponent } from '../desk/send-menu.component';
import { SWAN_PAST, SWAN_SHELL } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { ExactTextComponent } from '../kit/exact-text.component';
import { MenuComponent } from '../kit/menu.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { TextPaneComponent } from '../kit/text-pane.component';
import { PastButtonComponent } from '../past/past-button.component';
import { PastStripComponent } from '../past/past-strip.component';
import { rowOf } from '../shell/key-rows';
import { MixBarComponent } from './mix-bar.component';
import { messageTints, mixedTints, readoutFor } from './mix-words';
import { MixStore } from './mix.store';

/** Narrower than this, some titles in the bar become symbols. */
const SHORT = 1000;

@Component({
  selector: 'swan-mix-screen',
  imports: [BoardComponent, ButtonDirective, CopyButtonComponent, ExactTextComponent, FilterRowComponent, MenuComponent, MixBarComponent, PastButtonComponent, PastStripComponent, ProblemBarComponent,
    PutBackComponent, SendMenuComponent, TextPaneComponent],
  template: `
    <div class="top">
      <swan-mix-bar [isShort]="room().width < short" />
      @if (past.inHand() || past.problem()) { <swan-past-strip screen="mix" /> }
    </div>
    <div class="texts">
      <swan-text-pane title="Message" [counted]="store.input()">
        <ng-container header>
          <swan-past-button screen="mix" />
          <button swanButton type="button" [disabled]="!store.input()" (click)="store.setInput('')">Clear</button>
        </ng-container>
        <swan-exact-text boxName="Message" [text]="store.input()" [tints]="inMessage()" (textChange)="store.setInput($event)" (pick)="pick($event)" />
      </swan-text-pane>
      <swan-text-pane title="Mixed" [counted]="store.output()">
        <ng-container header>
          <swan-send-menu screen="mix" [text]="store.output()" />
          <swan-put-back screen="mix" [text]="store.output()" />
          <swan-copy-button help="Copy the mixed text" [text]="store.output()" />
        </ng-container>
        <swan-problem-bar [text]="store.problem()" />
        <swan-exact-text boxName="Mixed" [text]="store.output()" [editable]="false" [tints]="inMixed()" />
      </swan-text-pane>
    </div>
    <swan-filter-row [query]="store.filter.query()" [readout]="readout()" [setting]="setting()" (queryChange)="store.filter.set($event)" (picked)="store.pickFirstMatch($event)"
      (settingChange)="store.setParam($event)" (settingDone)="store.closeSetting()">
      <swan-menu [entries]="menu()" help="Undo, the filter and the size of the names" (picked)="command($event)">Mix</swan-menu>
    </swan-filter-row>
    <swan-name-board [owner]="store" [pointer]="pointer" [size]="size()" />
  `,
  styleUrl: '../board/board-screen.css',
  styles: `swan-problem-bar { flex: 0 1 auto; min-height: 0; overflow: hidden; }`,
})
export class MixScreen {
  protected readonly store = inject(MixStore);
  protected readonly past = inject(SWAN_PAST);
  private readonly board = inject(BoardStore);
  private readonly filter = viewChild.required(FilterRowComponent);
  protected readonly room = elementSize();
  protected readonly short = SHORT;
  protected readonly pointer = boardPointer();
  protected readonly size = computed(() => sizeFor(this.board.size(), this.room()));
  protected readonly readout = computed(() => readoutFor(this.store, this.pointer()));
  protected readonly inMessage = computed(() => messageTints(this.store));
  protected readonly inMixed = computed(() => mixedTints(this.store));
  protected readonly menu = computed((): MenuEntry[] => [
    ...undoEntries(this.store), { kind: 'divider' }, { kind: 'item', id: 'find', label: 'Find a Transform', hint: 'Ctrl+L' }, { kind: 'divider' }, sizeEntries(this.board.size()),
  ]);
  protected readonly setting = computed((): ShownSetting | null => {
    const setting = this.store.setting();
    return setting && { ...setting, key: `${this.store.lit().size ? 'words' : 'rest'} ${setting.param.label}`, label: setting.param.label };
  });

  constructor() {
    const release = inject(SWAN_SHELL).keys([...undoKeys(this.store), rowOf('Ctrl+L', () => this.filter().focus())]);
    inject(DestroyRef).onDestroy(() => {
      release();
      this.store.forgetUndo();
    });
    void this.store.start();
  }

  protected pick({ places, adding }: TextPick): void {
    if (places.length) this.store.light(places, adding); else this.store.lightRest();
  }

  protected command(id: string): void {
    const size = sizeOfEntry(id);
    if (size) this.board.size.set(size);
    else if (id === 'undo') this.store.undo();
    else if (id === 'redo') this.store.redo();
    else this.filter().focus();
  }
}
