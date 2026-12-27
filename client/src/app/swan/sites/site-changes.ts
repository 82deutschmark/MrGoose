/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Every change the editor makes to a site: its fields, one file's text, files brought in, added, renamed or taken out. Each
 *          starts from the site as it is at that moment, not as it was drawn, and none brings back one that was deleted meanwhile.
 * SRP/DRY check: Pass - rules for paths are site.ts, reading files is the backend's SiteFiles, undo belongs to the Library, which also
 *          says what went in or out.
 */
import { Injectable, inject } from '@angular/core';
import type { LibraryId, LibrarySite } from '../contracts';
import { SWAN_BACKEND, SWAN_BRIDGE, SWAN_LIBRARY } from '../desk/tokens';
import { freePath, siteTitle, textFile, withFileRenamed, withFiles } from './site';
import { SitesStore } from './sites.store';

@Injectable({ providedIn: 'root' })
export class SiteChanges {
  private readonly library = inject(SWAN_LIBRARY);
  private readonly bridge = inject(SWAN_BRIDGE);
  private readonly backend = inject(SWAN_BACKEND);
  private readonly sites = inject(SitesStore);

  private now(id: LibraryId): LibrarySite | null {
    const one = this.library.item(id);
    return one?.kind === 'site' ? one.item : null;
  }

  /** With `said` the change can be taken back in sight, also where it would pass for typing. */
  set(id: LibraryId, change: Partial<LibrarySite>, said?: string): void {
    const now = this.now(id);
    if (now) this.library.put({ kind: 'site', item: { ...now, ...change, changed: new Date().toISOString() } }, said);
  }

  type(id: LibraryId, path: string, text: string): void {
    const now = this.now(id);
    if (now?.files.some(file => file.path === path)) this.set(id, { files: withFiles(now.files, [textFile(path, text)]) });
  }

  remove(id: LibraryId, path: string): void {
    const now = this.now(id);
    if (now) this.set(id, { files: now.files.filter(file => file.path !== path) });
  }

  /** An empty text file, or another name for the one at `from`. Gives the path, or null after saying why not. */
  name(id: LibraryId, typed: string, from: string | null): string | null {
    const now = this.now(id);
    if (!now) return null;
    const path = freePath(now.files.filter(file => file.path !== from), typed);
    const files = path && (from === null ? withFiles(now.files, [textFile(path, '')]) : withFileRenamed(now.files, from, typed));
    if (!files) {
      this.sites.complain(`“${typed}” cannot be the name of a file here, or there is one by that name already.`);
      return null;
    }
    if (path !== from) this.set(id, { files });
    return path;
  }

  async choose(id: LibraryId, what: 'files' | 'folder'): Promise<void> {
    const chosen = await this.bridge.files.choose({ title: what === 'files' ? 'Add Files' : 'Add a Folder', what });
    if ('problem' in chosen) this.sites.complain(chosen.problem);
    else if (chosen.files.length) await this.bringIn(id, chosen.files.map(file => file.path));
  }

  async drop(id: LibraryId, files: File[]): Promise<void> {
    const places = await Promise.all(files.map(file => this.bridge.files.dropped(file))), paths: string[] = [];
    for (const place of places) {
      if ('problem' in place) { this.sites.complain(place.problem); return; }
      paths.push(place.path);
    }
    if (paths.length) await this.bringIn(id, paths);
  }

  private async bringIn(id: LibraryId, paths: string[]): Promise<void> {
    const answer = await this.backend.call('POST /api/swan/sites/read', null, { paths, as: 'files' });
    if ('problem' in answer) { this.sites.complain(answer.problem); return; }
    const now = this.now(id);
    if (!now) return;
    const { files } = answer, isNew = files.some(({ path, text, blob }) => { const old = now.files.find(file => file.path === path); return !old || old.text !== text || old.blob !== blob; });
    if (isNew) this.set(id, { files: withFiles(now.files, files) }, `${files.length === 1 ? files[0].path : `${files.length} files`} went in “${siteTitle(now)}”.`);
  }
}
