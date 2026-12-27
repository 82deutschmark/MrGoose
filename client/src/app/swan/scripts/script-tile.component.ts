/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One script as a tile, put on a <button>: a few of its letters and its name. Scripts read from top to bottom show their
 *          letters in a column beside the name. Mongolian's join up, so they are drawn as a line and turned instead.
 *          Ported from ScriptTile and SampleColumn in ScriptsView.swift.
 * SRP/DRY check: Pass - looks only. Clicks are the button's own.
 */
import { Component, computed, input } from '@angular/core';
import type { Script } from './scripts-table';

@Component({
  selector: 'button[swanScriptTile]',
  host: { '[class.picked]': 'isPicked()', '[class.beside]': 'isColumn()', '[attr.aria-pressed]': 'isPicked()', '[title]': 'help()' },
  template: `
    <span class="sample" [class.turned]="script().id === 'Mong'" aria-hidden="true">{{ sample() }}</span>
    <span class="name">{{ script().name }}</span>
  `,
  styles: `
    :host { display: flex; flex-direction: column; align-items: center; justify-content: center; min-width: 0; height: 44px; padding: 0 2px; overflow: hidden; border: 1px solid var(--swan-line); border-radius: 6px;
      background: var(--swan-panel); color: var(--swan-text); font-size: 11px; white-space: nowrap; cursor: default; outline-offset: -2px; }
    :host(:hover) { border-color: var(--swan-key-edge); }
    :host(.picked) { border-color: var(--swan-accent); background: var(--swan-accent); color: var(--swan-on-accent); }
    :host(.picked:focus-visible) { outline-color: var(--swan-on-accent); }
    :host(.beside) { flex-direction: row; gap: 6px; }
    .sample { flex: none; height: 24px; font: 16px/24px var(--swan-letters); }
    .name { max-width: 100%; overflow: hidden; line-height: 14px; text-overflow: ellipsis; }
    :host(.beside) .sample { display: flex; align-items: center; justify-content: center; width: 18px; height: 40px; font-size: 11px; line-height: 13px; white-space: pre; }
    .sample.turned { writing-mode: vertical-lr; }
    :host(.beside) .turned { font-size: 15px; line-height: 18px; }
  `,
})
export class ScriptTileComponent {
  readonly script = input.required<Script>({ alias: 'swanScriptTile' });
  readonly isPicked = input(false);
  protected readonly isColumn = computed(() => this.script().reading === 'topToBottom');
  protected readonly sample = computed(() => {
    const { id, sample } = this.script();
    return this.isColumn() && id !== 'Mong' ? Array.from(sample).slice(0, 3).join('\n') : sample;
  });
  protected readonly help = computed(() => { const { name, note } = this.script(); return note ? `${name}. ${note}` : name; });
}
