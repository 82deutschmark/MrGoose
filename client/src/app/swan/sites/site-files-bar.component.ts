/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Over the source of a site: which of its files is shown, its size, and the menu that adds, renames and removes files. From the
 *          left half of SiteEditor in SiteView.swift.
 * SRP/DRY check: Pass - the changes are SiteChanges, asking for a name is the kit's.
 */
import { Component, computed, inject, input, output, signal } from '@angular/core';
import type { LibrarySite, MenuEntry } from '../contracts';
import { MenuComponent } from '../kit/menu.component';
import { PopoverComponent } from '../kit/popover.component';
import { SaveNameComponent } from '../kit/save-name.component';
import { SITE_INDEX, fileAt, sizeText } from './site';
import { SiteChanges } from './site-changes';

@Component({
  selector: 'swan-site-files-bar',
  imports: [MenuComponent, PopoverComponent, SaveNameComponent],
  template: `
    <select aria-label="File" (change)="pathChange.emit($any($event.target).value)">@for (file of site().files; track file.path) { <option [value]="file.path" [selected]="file.path === path()">{{ file.path }}</option> }</select>
    <span #menu class="menu"><swan-menu [entries]="entries()" (picked)="pick($event)">Files</swan-menu></span>
    <span class="size">{{ size() }}</span>
    <swan-popover [open]="naming() !== null" [anchor]="menu" [width]="360" (openChange)="naming.set(null)">
      @if (naming(); as asked) {
        <h3>{{ asked.from === null ? 'New Text File' : 'Name of This File' }}</h3>
        <p>A slash puts it in a folder, such as pictures/logo.svg.</p>
        <swan-save-name label="Such as about.html" [name]="asked.name" (saved)="name($event, asked.from)" (cancelled)="naming.set(null)" />
      }
    </swan-popover>
  `,
  styles: `
    :host { display: flex; align-items: center; flex: none; gap: 6px; height: 30px; padding: 0 8px; border-bottom: 1px solid var(--swan-line); }
    select { flex: 0 1 220px; min-width: 60px; }
    .menu { flex: none; }
    .size { margin-left: auto; color: var(--swan-quiet); font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    h3 { margin: 12px 12px 0; font-size: 12px; }
    p { margin: 2px 12px 0; color: var(--swan-quiet); font-size: 11px; }
  `,
})
export class SiteFilesBarComponent {
  readonly site = input.required<LibrarySite>();
  readonly path = input.required<string>();
  readonly pathChange = output<string>();

  private readonly changes = inject(SiteChanges);
  /** `from`: the file that gets another name, or null for a new one. */
  protected readonly naming = signal<{ name: string; from: string | null } | null>(null);
  protected readonly size = computed(() => { const file = fileAt(this.site(), this.path()); return file ? sizeText(file.size) : ''; });
  protected readonly entries = computed((): MenuEntry[] => [
    { kind: 'item', id: 'files', label: 'Add Files…' }, { kind: 'item', id: 'folder', label: 'Add a Folder…' }, { kind: 'item', id: 'new', label: 'New Text File…' },
    ...this.path() === SITE_INDEX ? [] : [
      { kind: 'divider' }, { kind: 'item', id: 'rename', label: `Rename ${this.path()}…` }, { kind: 'item', id: 'remove', label: `Remove ${this.path()}` },
    ] as const,
  ]);

  protected pick(id: string): void {
    if (id === 'files' || id === 'folder') void this.changes.choose(this.site().id, id);
    else if (id === 'new') this.naming.set({ name: `page-${this.site().files.length + 1}.html`, from: null });
    else if (id === 'rename') this.naming.set({ name: this.path(), from: this.path() });
    else this.changes.remove(this.site().id, this.path());
  }

  protected name(typed: string, from: string | null): void {
    this.naming.set(null);
    const path = this.changes.name(this.site().id, typed, from);
    if (path) this.pathChange.emit(path);
  }
}
