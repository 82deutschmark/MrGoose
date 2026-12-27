/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The two rows on top of the Mix screen: the words you picked, and The Rest with its slider. One of them is lit, and that is
 *          the one a click on the board changes. The saved mixes are at the end of the first.
 * SRP/DRY check: Pass - MixBar.swift, looks only; every change to the mix is the store's.
 */
import { Component, ElementRef, afterRenderEffect, computed, inject, input, signal, viewChild } from '@angular/core';
import { savedEntries, savedPick } from '../board/saved-names';
import { screenRow } from '../desk/screens';
import { ButtonDirective } from '../kit/button.directive';
import { ChipComponent } from '../kit/chip.component';
import { groupEmoji } from '../kit/emoji';
import { IconComponent } from '../kit/icon.component';
import { KeyDirective } from '../kit/key.directive';
import { MenuComponent } from '../kit/menu.component';
import { NameLabelComponent } from '../kit/name-label.component';
import { PopoverComponent } from '../kit/popover.component';
import { SaveNameComponent } from '../kit/save-name.component';
import { wordCount } from './mix-words';
import { MixStore } from './mix.store';
import { type Look, lookKey } from './mixer';

@Component({
  selector: 'swan-mix-bar',
  imports: [ButtonDirective, ChipComponent, IconComponent, KeyDirective, MenuComponent, NameLabelComponent, PopoverComponent, SaveNameComponent],
  template: `
    <div class="line">
      <span class="title picked" [class.lit]="store.lit().size">Picked words</span>
      @if (store.lit().size; as count) {
        <span class="count">{{ wordCount(count) }}</span>
        @if (store.litLook(); as look) {
          @if (look.length) { <swan-chip class="look" [help]="store.nameOf(look)"><swan-name-label [emoji]="emojiOf(look)" [text]="store.nameOf(look)" /></swan-chip> } @else { <swan-chip>as it is</swan-chip> }
        } @else { <span class="hint">{{ store.litIsByHand() ? 'different looks' : 'up to the slider' }}</span> }
        <button swanButton type="button" title="These words stay as they are, whatever the slider says" (click)="store.keepPlain()">Keep as Is</button>
        <button swanButton type="button" aria-label="Let the Slider Decide" title="Let the Slider Decide: these words go back to The Rest" [disabled]="!store.litIsByHand()" (click)="store.letGo()">
          @if (isShort()) { <swan-icon name="sliders" [size]="12" /> } @else { Let the Slider Decide }</button>
        <button swanButton type="button" aria-label="Use Transform’s Chain" title="Use Transform’s Chain: give these words every step that is on the Transform screen now" (click)="store.useChain()">
          @if (isShort()) { <swan-icon name="link" [size]="12" /> } @else { Use Transform’s Chain }</button>
      } @else { <span class="hint">Click a word in your message, or drag over several, then click a name below.</span> }
      <span class="gap"></span>
      <swan-menu [entries]="mixes()" [disabled]="!store.saved().length" [help]="store.saved().length ? 'Use a mix you saved' : 'The mixes you save are kept here'" (picked)="pickSaved($event)">Mixes</swan-menu>
      <span #save><button swanButton type="button" aria-haspopup="dialog" title="Keep these names, the slider and Join Neighbours for other messages" [disabled]="!store.canSave()" (click)="isSaving.set(!isSaving())">Save Mix…</button></span>
      <swan-popover [open]="isSaving()" [anchor]="save" [width]="400" (openChange)="isSaving.set($event)">
        @if (isSaving()) { <swan-save-name label="Name" [name]="store.suggestedName()" [taken]="taken()" (saved)="keep($event)" (cancelled)="isSaving.set(false)" /> }
      </swan-popover>
    </div>
    <div class="line">
      <button swanKey class="title" type="button" [isLit]="!store.lit().size" [attr.aria-pressed]="!store.lit().size" (click)="store.lightRest()"
        title="Every word you did not set by hand. Light this, then click names below to add them or take them out."><swan-name-label [emoji]="emoji" text="The Rest" /></button>
      @if (store.mix().looks.length) {
        <div #looks class="looks">
          @for (look of store.mix().looks; track keyOf(look)) {
            <swan-chip class="look"><swan-name-label [emoji]="emojiOf(look)" [text]="store.nameOf(look)" />
              <button class="remove" type="button" [attr.aria-label]="'Remove ' + store.nameOf(look)" [title]="'Take ' + store.nameOf(look) + ' out of The Rest'" (click)="store.remove(look)"><swan-icon name="cross" [size]="9" /></button></swan-chip>
          }
        </div>
      } @else { <span class="hint gap">{{ store.lit().size ? 'No names yet.' : 'Click names below to mix them in.' }}</span> }
      <button swanButton type="button" aria-label="Add Transform’s Chain" title="Add Transform’s Chain: every step that is on the Transform screen now, as one more look in The Rest" (click)="store.lightRest(); store.useChain()"><swan-icon name="link" [size]="12" /></button>
      <label class="amount" title="How many of the other words change. More only adds words; the ones that changed already stay changed.">
        <input #slider type="range" min="0" max="1" step="0.01" aria-label="How many of the rest change" [style.width.px]="isShort() ? 90 : 160" [attr.aria-valuetext]="share()" [value]="store.mix().amount" (input)="store.setAmount(slider.valueAsNumber)" />
        <span aria-hidden="true">{{ share() }}</span>
      </label>
      <button swanButton type="button" aria-label="Shuffle" title="Shuffle: change other words, with the same mix" [disabled]="!store.mix().looks.length" (click)="store.shuffle()">
        @if (isShort()) { <swan-icon name="shuffle" [size]="12" /> } @else { Shuffle }</button>
      <label class="join" title="Join Neighbours: words that stand together and have the same look change as one piece, spaces included. This matters for ciphers.">
        <input #joins type="checkbox" aria-label="Join Neighbours" [checked]="store.mix().joins" (change)="store.setJoins(joins.checked)" />{{ isShort() ? 'Join' : 'Join Neighbours' }}</label>
      <button swanButton type="button" title="Every word plain again, and nothing in The Rest. Your message and the saved mixes stay." [disabled]="isClear()" (click)="store.clear()">Clear</button>
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .line { display: flex; align-items: center; gap: 8px; height: 26px; min-width: 0; }
    .line > * { flex: none; }
    .title { width: 102px; }
    .picked { height: 24px; padding: 0 8px; border-radius: 5px; line-height: 24px; }
    .title.lit { font-weight: 600; }
    .picked.lit { box-shadow: inset 0 0 0 1.5px var(--swan-lit); }
    .count { font-variant-numeric: tabular-nums; }
    .line > .hint { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--swan-quiet); }
    .line > .gap { flex: 1 1 0; min-width: 0; }
    .line > .look { flex: 0 1 auto; }
    .looks { display: flex; gap: 4px; min-width: 0; overflow: auto hidden; scrollbar-width: none; }
    .line > .looks { flex: 1 1 0; }
    .looks::-webkit-scrollbar { display: none; }
    .looks swan-chip { flex: none; height: 24px; font-size: 12px; }
    .remove { display: grid; place-items: center; width: 16px; height: 16px; margin-left: 4px; padding: 0; border: 0; border-radius: 3px; background: none; color: var(--swan-quiet); }
    .remove:hover { background: var(--swan-panel); color: var(--swan-text); }
    .remove:focus-visible { outline-offset: -2px; }
    .amount, .join { display: flex; align-items: center; gap: 6px; }
    .amount span { width: 126px; overflow: hidden; font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  `,
})
export class MixBarComponent {
  /** In a small window some titles become symbols, so that nothing is cut off. */
  readonly isShort = input(false);
  protected readonly store = inject(MixStore);
  private readonly row = viewChild<ElementRef<HTMLElement>>('looks');
  protected readonly isSaving = signal(false);
  protected readonly emoji = screenRow('mix').emoji;
  protected readonly wordCount = wordCount;
  protected readonly keyOf = lookKey;
  protected readonly mixes = computed(() => savedEntries(this.store.saved()));
  protected readonly taken = computed(() => this.store.saved().map(saved => saved.name));
  protected readonly isClear = computed(() => !this.store.mix().looks.length && !Object.keys(this.store.byHand()).length);
  protected readonly share = computed(() => {
    const { changed, free } = this.store.counts();
    return `${Math.round(this.store.mix().amount * 100)}%, ${changed} of ${wordCount(free)}`;
  });

  constructor() {
    // The name that was added last is in view.
    afterRenderEffect({
      read: () => {
        this.store.mix().looks.length;
        const row = this.row()?.nativeElement;
        if (row) row.scrollLeft = row.scrollWidth;
      },
    });
  }

  protected emojiOf(look: Look): string { return groupEmoji(this.store.groupOf(look)); }

  protected pickSaved(id: string): void {
    const picked = savedPick(this.store.saved(), id);
    if (picked?.forgets) this.store.forget(picked.item);
    else if (picked) this.store.use(picked.item);
  }

  protected keep(name: string): void {
    this.store.save(name);
    this.isSaving.set(false);
  }
}
