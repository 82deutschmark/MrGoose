/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One marker as a key. A click puts it in, exactly as it is written in the help text; the right-click menu copies it. A name
 *          too long for its place is cut in the middle, because names that belong together often differ only at the end. A
 *          name that is easy to mix up is tinted, with the characters that differ in colour.
 * SRP/DRY check: Pass - MarkerKey in MarkerBoardView.swift. The key is the kit's; what a click does is the store's.
 */
import { Component, computed, inject, input } from '@angular/core';
import { SWAN_DIALOGS } from '../desk/tokens';
import { KeyDirective } from '../kit/key.directive';
import { MarkerStore } from './marker.store';

export interface NamePiece { text: string; differs: boolean; }
/** The last characters, which always stay. */
const TAIL = 7;

/** Cuts the pieces before the last few characters. A short name has no second part. */
export function cutInMiddle(pieces: readonly NamePiece[], tail = TAIL): [start: NamePiece[], end: NamePiece[]] {
  const signs = pieces.flatMap(piece => [...piece.text].map(text => ({ text, differs: piece.differs })));
  if (signs.length <= tail * 2) return [[...pieces], []];
  const joined = (part: NamePiece[]) => part.reduce<NamePiece[]>((all, sign) => {
    const last = all.at(-1);
    if (last?.differs === sign.differs) last.text += sign.text; else all.push({ ...sign });
    return all;
  }, []);
  return [joined(signs.slice(0, -tail)), joined(signs.slice(-tail))];
}

@Component({
  selector: 'swan-marker-key',
  imports: [KeyDirective],
  template: `
    <button swanKey type="button" [height]="20" [class.alike]="!!more()" [title]="marker() + more()" [attr.aria-label]="spoken()" (click)="store.put(marker())" (contextmenu)="menu($event)">
      <span class="start">@for (piece of parts()[0]; track $index) {<span [class.differs]="piece.differs">{{ piece.text }}</span>}</span>
      @if (parts()[1].length) {<span class="end">@for (piece of parts()[1]; track $index) {<span [class.differs]="piece.differs">{{ piece.text }}</span>}</span>}
    </button>
  `,
  styles: `
    :host { display: inline-flex; min-width: 0; max-width: 100%; }
    button { --swan-key-padding: 0 6px; gap: 0; font-size: 11px; }
    .start { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: pre; }
    .end { flex: none; white-space: pre; }
    .differs { color: var(--swan-lit); font-weight: 700; }
    .alike::after { content: ""; position: absolute; inset: 0 0 1px; border: 1px solid color-mix(in srgb, var(--swan-lit) 60%, transparent); border-radius: inherit; background: color-mix(in srgb, var(--swan-lit) 13%, transparent); pointer-events: none; }
  `,
})
export class MarkerKeyComponent {
  readonly marker = input.required<string>();
  readonly pieces = input.required<readonly NamePiece[]>();
  /** For a screen reader. */
  readonly spoken = input.required<string>();
  /** Lines under the marker in the help: the names it is easy to take this one for. */
  readonly more = input('');
  protected readonly store = inject(MarkerStore);
  private readonly dialogs = inject(SWAN_DIALOGS);
  protected readonly parts = computed(() => cutInMiddle(this.pieces()));

  protected async menu(event: MouseEvent): Promise<void> {
    event.preventDefault();
    const marker = this.marker();
    // From the keyboard there is no point, so it opens at the key.
    const { left, bottom } = (event.currentTarget as HTMLElement).getBoundingClientRect(), point = event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : { x: left, y: bottom };
    if (await this.dialogs.menuAt(point, [{ kind: 'item', id: 'copy', label: `Copy ${marker}` }]) === 'copy') await this.store.copy(marker);
  }
}
