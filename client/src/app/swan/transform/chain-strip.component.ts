/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The chain at the top of the Transform screen: numbered steps, then a + slot. Exactly one is lit, and that is the one a click
 *          on the board changes. Steps are dragged to another place, and a right click has the rest.
 * SRP/DRY check: Pass - TransformStrip.swift, looks only; every change to the chain is the store's.
 */
import { Component, ElementRef, afterRenderEffect, inject } from '@angular/core';
import type { MenuEntry } from '../contracts';
import { BoardStore } from '../board/board.store';
import { SWAN_DIALOGS } from '../desk/tokens';
import type { KeyedStep } from '../engine/chain-runner';
import { ButtonDirective } from '../kit/button.directive';
import { groupEmoji } from '../kit/emoji';
import { IconComponent } from '../kit/icon.component';
import { KeyDirective } from '../kit/key.directive';
import { NameLabelComponent } from '../kit/name-label.component';
import { TransformStore } from './transform.store';

/** Not text, so a step dropped on a text box types nothing. */
const DRAGGED = 'application/x-swan-step';

@Component({
  selector: 'swan-chain-strip',
  imports: [ButtonDirective, IconComponent, KeyDirective, NameLabelComponent],
  template: `
    <div class="strip" role="group" aria-label="Chain">
      @for (one of store.steps(); track one.key) {
        <span class="place" draggable="true" [class.alone]="store.steps().length < 2" (dragstart)="drag($event, one)" (dragover)="over($event)" (drop)="drop($event, $index)" (contextmenu)="menu($event, one)">
          <button swanKey type="button" [class.wrong]="problemOf(one)" [isLit]="one.key === store.lit()" [attr.data-lit]="one.key === store.lit() || null" [attr.aria-pressed]="one.key === store.lit()"
            [title]="problemOf(one) ?? 'Click to light this step. Drag to move it.'" (click)="store.light(one.key)">
            @if (problemOf(one)) { <swan-icon name="warning" [size]="12" /> }
            <span class="number">{{ $index + 1 }}</span>
            <swan-name-label [emoji]="emojiOf(one)" [text]="board.labelOf(one.step)" />
            @if (one.step.param) { <span class="param">{{ one.step.param }}</span> }
          </button>
          @if (store.steps().length > 1) {
            <button class="remove" type="button" [attr.aria-label]="'Remove ' + board.labelOf(one.step)" [title]="'Remove ' + board.labelOf(one.step)" (click)="store.remove(one.key)"><swan-icon name="cross" [size]="9" /></button>
          }
        </span>
        <swan-icon class="next" name="chevron-right" [size]="9" />
      }
      <button swanKey class="add" type="button" title="Light this, then click names below to build a chain (Ctrl+K)" [isLit]="store.lit() === null" [attr.data-lit]="store.lit() === null || null" [attr.aria-pressed]="store.lit() === null"
        (click)="store.light(null)" (dragover)="over($event)" (drop)="drop($event, store.steps().length - 1)">
        {{ store.lit() === null ? '+ Step ' + (store.steps().length + 1) + ': pick a name' : '+ Add a Step' }}
      </button>
    </div>
    <button swanButton type="button" title="Keep only the last step" [disabled]="store.steps().length < 2" (click)="store.clearChain()">Clear Chain</button>
    <button swanButton type="button" [disabled]="store.hasOwnNames()" [title]="store.hasOwnNames()
      ? 'The website has no scripts or small codes, so a link cannot carry this chain. Remove those steps to copy one.' : 'A link that opens this chain on markbarney.net'" (click)="store.copyLink()">Copy Link</button>
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 6px; height: 30px; min-width: 0; }
    .strip { display: flex; flex: 1; align-items: center; gap: 4px; min-width: 0; height: 30px; padding: 0 2px; overflow: auto hidden; scrollbar-width: none; }
    .strip::-webkit-scrollbar { display: none; }
    .place { position: relative; display: inline-flex; flex: none; --swan-key-padding: 0 21px 0 7px; }
    .alone { --swan-key-padding: 0 7px; }
    [data-lit] { font-weight: 600; }
    .add[data-lit] { color: var(--swan-lit); }
    .number, .param, .next { color: var(--swan-quiet); font-weight: 400; }
    .number { font-variant-numeric: tabular-nums; }
    .param { max-width: 90px; overflow: hidden; text-overflow: ellipsis; }
    .wrong, .wrong .number { color: var(--swan-problem); }
    .remove { position: absolute; top: 3px; right: 3px; display: grid; place-items: center; width: 17px; height: 17px; padding: 0; border: 0; border-radius: 3px; background: none; color: var(--swan-quiet); }
    .remove:hover { background: var(--swan-chip); color: var(--swan-text); }
  `,
})
export class ChainStripComponent {
  protected readonly store = inject(TransformStore);
  protected readonly board = inject(BoardStore);
  private readonly dialogs = inject(SWAN_DIALOGS);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    // The lit one stays in view, also when a step was added while + is lit.
    afterRenderEffect({
      read: () => {
        this.store.steps();
        this.store.lit();
        this.host.querySelector('[data-lit]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      },
    });
  }

  protected emojiOf({ step }: KeyedStep): string { return groupEmoji(this.board.groupOf(step)); }
  protected problemOf({ key }: KeyedStep): string | null { const failure = this.store.failure(); return failure?.key === key ? failure.message : null; }

  protected drag(event: DragEvent, { key }: KeyedStep): void {
    if (!event.dataTransfer) return;
    event.dataTransfer.setData(DRAGGED, key);
    event.dataTransfer.effectAllowed = 'move';
  }
  protected over(event: DragEvent): void { if (event.dataTransfer?.types.includes(DRAGGED)) event.preventDefault(); }
  protected drop(event: DragEvent, place: number): void {
    const key = event.dataTransfer?.getData(DRAGGED);
    if (!key) return;
    event.preventDefault();
    this.store.moveTo(key, place);
  }

  protected async menu(event: MouseEvent, { key }: KeyedStep): Promise<void> {
    event.preventDefault();
    const { store } = this, entries: MenuEntry[] = [
      { kind: 'item', id: 'left', label: 'Move Left', disabled: !store.canMove(key, -1) }, { kind: 'item', id: 'right', label: 'Move Right', disabled: !store.canMove(key, 1) },
      { kind: 'item', id: 'duplicate', label: 'Duplicate' }, { kind: 'item', id: 'remove', label: 'Remove', disabled: store.steps().length < 2 },
      { kind: 'divider' }, { kind: 'item', id: 'copy', label: 'Copy Output up to Here', disabled: store.madeBy(key) === null },
    ];
    switch (await this.dialogs.menuAt({ x: event.clientX, y: event.clientY }, entries)) {
      case 'left': store.move(key, -1); break;
      case 'right': store.move(key, 1); break;
      case 'duplicate': store.duplicate(key); break;
      case 'remove': store.remove(key); break;
      case 'copy': store.copyOutputUpTo(key); break;
    }
  }
}
