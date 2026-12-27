/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Transform screen, top to bottom: the chain, input beside output, the filter with its readout, and the board of every
 *          transform, script and small code.
 * SRP/DRY check: Pass - TransformView.swift, layout only; state is transform.store.ts, the chain is chain-strip, the names are board/.
 */
import { Component, DestroyRef, computed, inject, viewChild } from '@angular/core';
import { sizeFor } from '../board/board-layout';
import { boardPointer } from '../board/board-owner';
import { BoardComponent } from '../board/board.component';
import { BoardStore } from '../board/board.store';
import { CopyButtonComponent } from '../board/copy-button.component';
import { elementSize } from '../board/element-size';
import { FilterRowComponent, type Readout, type ShownSetting } from '../board/filter-row.component';
import { sizeOfEntry } from '../board/size-entries';
import { PutBackComponent } from '../desk/put-back.component';
import { SendMenuComponent } from '../desk/send-menu.component';
import { SWAN_PAST, SWAN_SHELL } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { ExactTextComponent } from '../kit/exact-text.component';
import { IconComponent } from '../kit/icon.component';
import { MenuComponent } from '../kit/menu.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { TextPaneComponent } from '../kit/text-pane.component';
import { PastButtonComponent } from '../past/past-button.component';
import { PastStripComponent } from '../past/past-strip.component';
import { ChainStripComponent } from './chain-strip.component';
import { PutAllComponent } from './put-all.component';
import { runEntry, tagEntries, transformEntries, transformKeys } from './transform-menu';
import { TransformStore } from './transform.store';

@Component({
  selector: 'swan-transform-screen',
  imports: [BoardComponent, ButtonDirective, ChainStripComponent, CopyButtonComponent, ExactTextComponent, FilterRowComponent, IconComponent, MenuComponent, PastButtonComponent, PastStripComponent,
    ProblemBarComponent, PutAllComponent, PutBackComponent, SendMenuComponent, TextPaneComponent],
  template: `
    <div class="top">
      <swan-chain-strip />
      @if (past.inHand() || past.problem()) { <swan-past-strip screen="transform" /> }
    </div>
    <div class="texts">
      <swan-text-pane title="Input" [counted]="store.input()">
        <ng-container header>
          <swan-past-button screen="transform" />
          <swan-menu [entries]="tags().entries" (picked)="insert($event)">Tags</swan-menu>
          <button swanButton type="button" [disabled]="!store.input()" (click)="store.setInput('')">Clear</button>
        </ng-container>
        <swan-exact-text boxName="Input" [text]="store.input()" (textChange)="store.setInput($event)" />
      </swan-text-pane>
      <swan-text-pane title="Output" [counted]="store.output()">
        <ng-container header>
          <button swanButton class="use" type="button" title="Use the output as the new input" aria-label="Use as Input" [class.crowded]="past.inHand()" [disabled]="!store.hasOutput()" (click)="store.useOutputAsInput()">
            <span class="word">Use as Input</span><swan-icon class="symbol" name="arrow-left" [size]="12" />
          </button>
          <swan-send-menu screen="transform" [text]="usable()" />
          <swan-put-all />
          <swan-put-back screen="transform" [text]="usable()" />
          <swan-copy-button help="Copy the output" [text]="usable()" [crowded]="past.inHand() !== null" />
        </ng-container>
        <swan-problem-bar [text]="store.problem()" />
        <swan-exact-text boxName="Output" [text]="store.output()" [editable]="false" />
      </swan-text-pane>
    </div>
    <swan-filter-row [query]="store.filter.query()" [readout]="readout()" [setting]="setting()" (queryChange)="store.filter.set($event)" (picked)="store.pickFirstMatch($event)"
      (settingChange)="store.setParam(store.settingStep().key, $event)" (settingDone)="store.closeSetting()">
      <swan-menu [entries]="menu()" help="The chain, the names and their shortcuts" (picked)="command($event)">Transform</swan-menu>
    </swan-filter-row>
    <swan-name-board [owner]="store" [pointer]="pointer" [size]="size()" />
  `,
  styleUrl: '../board/board-screen.css',
  styles: `
    .symbol { display: none; }
    swan-problem-bar { flex: 0 1 auto; min-height: 0; overflow: hidden; }
    @container pane (width < 340px) { .word { display: none; } .symbol { display: inline-flex; } }
    @container pane (width < 560px) { .crowded .word { display: none; } .crowded .symbol { display: inline-flex; } }
  `,
})
export class TransformScreen {
  protected readonly store = inject(TransformStore);
  protected readonly past = inject(SWAN_PAST);
  private readonly board = inject(BoardStore);
  private readonly filter = viewChild.required(FilterRowComponent);
  private readonly room = elementSize();
  protected readonly pointer = boardPointer();
  protected readonly size = computed(() => sizeFor(this.board.size(), this.room()));
  protected readonly usable = computed(() => (this.store.hasOutput() ? this.store.output() : ''));
  protected readonly tags = computed(() => tagEntries(this.board.catalog()));
  protected readonly menu = computed(() => transformEntries(this.store, this.board.size()));

  protected readonly setting = computed((): ShownSetting | null => {
    const step = this.store.settingStep(), param = this.store.nameOf(step)?.param;
    if (!param) return null;
    return { key: step.key, label: `Step ${this.store.steps().indexOf(step) + 1}, ${param.label}`, param, value: step.step.param ?? param.default };
  });

  protected readonly readout = computed((): Readout => {
    const at = this.store.litIndex(), next = (at < 0 ? this.store.steps().length : at + 1) + 1;
    return { click: at < 0 ? `Click to add as step ${next}` : `Click to swap step ${at + 1}`, shift: at < 0 ? '' : `Shift-click to add as step ${next}`, about: this.about() };
  });

  constructor() {
    const release = inject(SWAN_SHELL).keys(transformKeys(this.store, () => this.filter().focus()));
    inject(DestroyRef).onDestroy(() => {
      release();
      this.store.forgetUndo();
    });
    void this.store.start();
  }

  /** The name under the pointer, or else the lit step's. */
  private about(): string {
    const over = this.pointer(), { filter } = this.store;
    if (!over && filter.matches()?.size === 0) return `No name fits “${filter.query()}”.`;
    const lit = this.store.steps()[this.store.litIndex()], name = over ?? (lit && this.store.nameOf(lit));
    if (!name) return '';
    // The lit step's setting already has its own box beside this.
    const setting = over?.param ? `, with a setting (${over.param.label})` : '';
    return `${name.label}${setting}: ${over && this.store.isIdle(over.id) ? 'would not change this text. ' : ''}${name.note}`;
  }

  protected insert(id: string): void {
    const tag = this.tags().tagOf(id);
    if (tag) void this.store.insertTag(tag);
  }

  protected command(id: string): void {
    const size = sizeOfEntry(id);
    if (size) this.board.size.set(size); else runEntry(id, this.store, () => this.filter().focus());
  }
}
