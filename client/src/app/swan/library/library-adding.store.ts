/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Files, folders and links that come into the library: chosen in a dialog or dropped on the screen. The backend copies a source
 *          and reads its text, and reads the files of a site; nothing is fetched from the web. One file that cannot be read does not
 *          keep the others out, and each says why.
 * SRP/DRY check: Pass - "Files and links" of LibraryModel.swift. Putting the item in is library.store.ts.
 */
import { Injectable, inject, signal } from '@angular/core';
import type { ChosenFile, FileKind, LibraryId, LibrarySource } from '../contracts';
import { SWAN_BACKEND, SWAN_BRIDGE } from '../desk/tokens';
import { newSite, newSource, shortTitle, withFiles } from './items';
import { LibraryShelf } from './library-shelf.store';
import { LibraryStore } from './library.store';

type Place = Pick<ChosenFile, 'path' | 'name' | 'isFolder'>;

const SOURCE_KINDS: FileKind[] = [
  { name: 'PDF and text files', extensions: ['pdf', 'txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'jsonl', 'yaml', 'yml', 'xml', 'html', 'htm', 'log', 'tex', 'rst'] },
  { name: 'All files', extensions: ['*'] },
];
const SITE_KINDS: FileKind[] = [{ name: 'Web pages and zips', extensions: ['html', 'htm', 'zip'] }];

const isPage = (place: Place) => !place.isFolder && /\.html?$/i.test(place.name);
const isSite = (place: Place) => place.isFolder || isPage(place) || /\.zip$/i.test(place.name);

@Injectable({ providedIn: 'root' })
export class LibraryAdding {
  private readonly backend = inject(SWAN_BACKEND);
  private readonly files = inject(SWAN_BRIDGE).files;
  private readonly shelf = inject(LibraryShelf);
  private readonly store = inject(LibraryStore);
  private readonly underWay = signal(0);
  /** How many files are being added now. */
  readonly adding = this.underWay.asReadonly();

  /** Windows cannot offer files and folders in one dialog, so a site has two entries in the menu. */
  async choose(what: 'source' | 'site' | 'siteFolder'): Promise<void> {
    const answer = await this.files.choose(what === 'source' ? { title: 'PDF or Text File', what: 'files', kinds: SOURCE_KINDS }
      : what === 'site' ? { title: 'Site from a File or Zip', what: 'files', kinds: SITE_KINDS } : { title: 'Site from a Folder', what: 'folder' });
    if ('problem' in answer) return this.store.say(answer.problem);
    if (what === 'source') await this.addSources(answer.files); else await this.addSites(answer.files);
  }

  /** Something dropped on the screen: files, or a link. */
  async drop(data: Pick<DataTransfer, 'files' | 'getData'>): Promise<void> {
    if (data.files.length) return this.dropFiles(Array.from(data.files));
    const link = data.getData('text/uri-list').split(/\r?\n/).find(line => line && !line.startsWith('#'));
    if (!link) return;
    const host = URL.canParse(link) ? new URL(link).host : '';
    this.store.add({ kind: 'source', item: newSource({ title: host || link, link }) });
  }

  /** Also for a box in an editor: a paper dropped there is one for the library, as anywhere else on the screen. */
  async dropFiles(files: File[]): Promise<void> {
    const answers = await Promise.all(files.map(file => this.files.dropped(file)));
    const problems = answers.flatMap(answer => ('problem' in answer ? [answer.problem] : []));
    await this.place(answers.flatMap(answer => ('problem' in answer ? [] : [answer])), problems);
  }

  /** While the list of sites is open, web pages, zips and folders become sites, and any other file goes in the site that is open. A page
   *  dropped with its style and pictures is one site. Everything else is a source. */
  private async place(places: Place[], problems: string[]): Promise<void> {
    if (this.shelf.part() !== 'site' || this.shelf.isSearching()) return this.addSources(places, problems);
    const sites = places.filter(isSite), others = places.filter(place => !isSite(place)), pages = sites.filter(isPage), open = this.shelf.selection();
    if (!others.length) return this.addSites(sites, [], problems);
    const page = pages.find(one => one.name.toLowerCase() === 'index.html') ?? pages[0];
    if (page) return this.addSites([page], places.filter(one => one !== page), problems);
    if (open && !sites.length) return this.addFiles(others, open, problems);
    return this.addSites(places, [], problems);   // says what is wrong with them
  }

  /** `others` go in the first of them. */
  private addSites(places: Place[], others: Place[] = [], problems: string[] = []): Promise<void> {
    return this.each(places, problems, async place => {
      const site = await this.backend.call('POST /api/swan/sites/read', null, { paths: [place.path], as: 'site' });
      if ('problem' in site) return site.problem;
      let made = newSite({ title: site.title, files: site.files });
      if (place === places[0] && others.length) {
        const more = await this.backend.call('POST /api/swan/sites/read', null, { paths: others.map(one => one.path), as: 'files' });
        if ('problem' in more) return more.problem;
        made = withFiles(made, more.files);
      }
      this.store.add({ kind: 'site', item: made });
      return null;
    });
  }

  /** Pictures and the like for a site. One by the same name is replaced, and that can be taken back. */
  private addFiles(places: Place[], id: LibraryId, problems: string[]): Promise<void> {
    return this.each([places], problems, async all => {
      const answer = await this.backend.call('POST /api/swan/sites/read', null, { paths: all.map(place => place.path), as: 'files' });
      if ('problem' in answer) return answer.problem;
      const one = this.store.item(id);
      if (one?.kind !== 'site') return null;
      const item = { ...withFiles(one.item, answer.files), changed: new Date().toISOString() };
      await this.store.change({ kind: 'site', item }, `${answer.files.length === 1 ? answer.files[0].path : `${answer.files.length} files`} went in “${shortTitle({ kind: 'site', item })}”.`);
      return null;
    });
  }

  /** The last one opens, unless the operator went on with something else while it was read. Then the bar on top says that it is there. */
  private addSources(places: Place[], problems: string[] = []): Promise<void> {
    const here = () => `${this.shelf.place()}\n${this.store.typed}`;
    let there = here();
    const add = (item: LibrarySource) => {
      if (there !== here()) return this.store.change({ kind: 'source', item }, `“${shortTitle({ kind: 'source', item })}” was added.`);
      this.store.add({ kind: 'source', item });
      there = here();
      return Promise.resolve();
    };
    return this.each(places, problems, async place => {
      const answer = await this.backend.call('POST /api/swan/sources', null, { paths: [place.path] });
      if ('problem' in answer) return answer.problem;
      const [{ warning, ...read }] = answer.sources;
      await add(newSource(read));
      return warning ?? null;
    });
  }

  /** One after another. `run` gives what went wrong, or null. */
  private async each<One>(all: One[], problems: string[], run: (one: One) => Promise<string | null>): Promise<void> {
    this.store.say(null);
    this.underWay.update(count => count + all.length);
    const said = [...problems];
    for (const one of all) {
      const problem = await run(one);
      if (problem) said.push(problem);
      this.underWay.update(count => count - 1);
    }
    if (said.length) this.store.say(said.join('\n'));
  }
}
