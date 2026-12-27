/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What happens to the operator's web pages once they leave the Library: uploading one to the Arena, choosing one for a tab,
 *          taking one off, and which ones the Arena has. Every call begins with a click of the operator's, and nothing on the
 *          Arena is replaced or removed without a question first. Ported from SitesModel.swift.
 * SRP/DRY check: Pass - a site and what is wrong with it is site.ts, the zip is packed by the backend, the clicks on the page are the
 *          page helper's, the document belongs to the Library.
 */
import { Injectable, Injector, computed, effect, inject, signal, untracked } from '@angular/core';
import type { Answer, ArenaSite, LibraryId, LibrarySite, SwanArenaTab, SwanSites, SwanTabId, TabPin } from '../contracts';
import { SWAN_ARENA, SWAN_BACKEND, SWAN_BRIDGE, SWAN_DIALOGS, SWAN_LIBRARY } from '../desk/tokens';
import { siteDomain, siteMark, siteProblems, siteTitle } from './site';

const OCCUPIED = 'Something else is being done with your sites. Wait until it is finished.';

/** A sentence on its way up to `problem`. */
class SiteTrouble extends Error {}

function must<Value extends object>(answer: Answer<Value>): Value {
  if ('problem' in answer) throw new SiteTrouble(answer.problem);
  return answer as Value;
}

@Injectable({ providedIn: 'root' })
export class SitesStore implements SwanSites {
  private readonly injector = inject(Injector);
  private readonly bridge = inject(SWAN_BRIDGE);

  private readonly there = signal<ArenaSite[] | null>(null);
  private readonly doing = signal<{ site: LibraryId | null; step: string } | null>(null);
  private readonly trouble = signal<string | null>(null);
  private readonly note = signal<string | null>(null);
  readonly onArena = this.there.asReadonly();
  readonly working = this.doing.asReadonly();
  readonly problem = this.trouble.asReadonly();
  /** What went well last. */
  readonly said = this.note.asReadonly();
  /** The operator's own sites, by name. */
  readonly own = computed(() => [...this.library.library().sites].sort((one, other) => siteTitle(one).localeCompare(siteTitle(other))));

  /** The mark of each site as it is now. A changed site is another object, so an old mark never counts for it. */
  private readonly marks = signal<ReadonlyMap<LibrarySite, string>>(new Map());
  private callId = '';

  constructor() {
    this.bridge.page.onStep(step => {
      if (step.call === this.callId) this.doing.update(now => now && { ...now, step: step.text });
    });
    effect(() => {
      const uploaded = this.library.library().sites.filter(site => site.uploadedMark), known = untracked(this.marks);
      if (uploaded.some(site => !known.has(site))) void this.mark(uploaded, known);
    });
  }

  private get library() { return this.injector.get(SWAN_LIBRARY); }
  private get arena() { return this.injector.get(SWAN_ARENA); }

  private async mark(sites: LibrarySite[], known: ReadonlyMap<LibrarySite, string>): Promise<void> {
    this.marks.set(new Map(await Promise.all(sites.map(async site => [site, known.get(site) ?? await siteMark(site)] as const))));
  }

  // ── Looking ──

  /** Whether the Arena has this one, as far as is known. */
  isThere(site: LibrarySite): boolean {
    const domain = siteDomain(site.domain), all = this.there();
    return domain !== '' && (all ? all.some(one => one.domain === domain) : site.uploadedDomain === domain);
  }

  /** What to know about one that is there but is not the same as here. null when it is the same, not there, or not known yet. */
  difference(site: LibrarySite): string | null {
    if (!this.isThere(site)) return null;
    if (site.uploadedDomain !== siteDomain(site.domain)) return 'The Arena has a site at this domain that is not known to be this one.';
    const mark = this.marks().get(site);
    return mark === undefined || mark === site.uploadedMark ? null : 'The Arena still has the page as it was before your last changes.';
  }

  forget(): void { this.trouble.set(null); this.note.set(null); }
  complain(problem: string): void { this.trouble.set(problem); this.note.set(null); }

  // ── For clicks ──

  refresh(): Promise<void> { return this.run(() => this.read()); }

  upload(site: LibrarySite): Promise<void> { return this.run(() => this.send(site)); }

  /** Chooses one of the Library for a tab. It is uploaded first when the Arena does not have it. */
  useOwn(site: LibrarySite, tab: SwanTabId): Promise<void> {
    return this.run(async () => {
      // Only the Arena's own list tells for sure, and it is not known yet after a launch.
      if (!this.there()) await this.read();
      if (!this.isThere(site) && !await this.send(site)) return;
      await this.choose(siteDomain(site.domain), tab);
      const now = this.library.item(site.id), difference = now?.kind === 'site' ? this.difference(now.item) : null;
      this.note.set(difference && `${difference} Upload Again replaces it.`);
    });
  }

  use(domain: string | null, tab: SwanTabId): Promise<void> {
    return this.run(async () => {
      await this.choose(domain, tab);
      this.note.set(null);
    });
  }

  async remove(domain: string): Promise<void> {
    const answer = await this.injector.get(SWAN_DIALOGS).ask({
      title: `Remove ${domain} from the Arena?`, text: 'Attempts that use it can no longer open it. What you have in the Library stays.',
      buttons: [{ id: 'remove', label: 'Remove', danger: true }, { id: 'cancel', label: 'Cancel' }],
    });
    if (answer !== 'remove') return;
    await this.run(async () => {
      try {
        const { sites } = await this.onPage(null, `Taking ${domain} off the Arena`, pin => this.bridge.page.call('removeSite', pin, { domain }));
        this.took(sites);
      } catch (error) { await this.lookAgain(); throw error; }
      this.note.set(`${domain} is off the Arena.`);
    });
  }

  private async run(work: () => Promise<unknown>): Promise<void> {
    this.forget();
    if (this.doing()) { this.trouble.set(OCCUPIED); return; }
    try { await work(); } catch (error) {
      if (!(error instanceof SiteTrouble)) console.error('A site could not be handled.', error);
      this.trouble.set(error instanceof SiteTrouble ? error.message : 'That did not work. Try it again.');
    } finally { this.doing.set(null); }
  }

  // ── On the page ──

  private async read(): Promise<void> {
    const { sites } = await this.onPage(null, 'Reading the Arena’s list', pin => this.bridge.page.call('sites', pin, {}));
    this.took(sites);
  }

  /** False when the operator would rather keep the one that is there. */
  private async send(given: LibrarySite): Promise<boolean> {
    const now = this.library.item(given.id);
    if (now?.kind !== 'site') throw new SiteTrouble('This site is not in the library any more.');
    const site = now.item, [wrong] = siteProblems(site), domain = siteDomain(site.domain), name = site.title.trim();
    if (wrong) throw new SiteTrouble(wrong);
    // The Arena's list decides whether one has to go, and it may be from before another program changed it.
    await this.read();
    const replacing = this.isThere(site);
    if (replacing && !await this.mayReplace(domain)) return false;
    this.doing.set({ site: site.id, step: 'Packing the files' });
    const mark = await siteMark(site), { zip } = must(await this.injector.get(SWAN_BACKEND).call('POST /api/swan/sites/pack', null, { files: site.files }));
    try {
      const { sites } = await this.onPage(site.id, 'Opening the Arena’s window for sites', (pin, call) => this.bridge.page.call('uploadSite', pin, { zip, domain, name, replacing }, call));
      this.took(sites);
    } catch (error) { await this.lookAgain(); throw error; }
    this.keepUploaded(site.id, { uploaded: new Date().toISOString(), uploadedMark: mark, uploadedDomain: domain });
    this.note.set(`${name} is on the Arena at ${domain}.`);
    return true;
  }

  private async mayReplace(domain: string): Promise<boolean> {
    return await this.injector.get(SWAN_DIALOGS).ask({
      title: `Replace ${domain} on the Arena?`, text: 'The one that is there now is removed first. A tab that has it may need it chosen again.',
      buttons: [{ id: 'replace', label: 'Replace', danger: true }, { id: 'cancel', label: 'Cancel' }],
    }) === 'replace';
  }

  private async choose(domain: string | null, id: SwanTabId): Promise<void> {
    const tab = this.arena.tabs().find(one => one.id === id);
    if (!tab?.challenge() || !tab.scenario()) throw new SiteTrouble('Open a challenge on the Arena page first.');
    if (tab.busy()) throw new SiteTrouble('The app is still working on this page. Try again when it is done.');
    this.doing.set({ site: null, step: domain ? `Choosing ${domain}` : 'Choosing no site' });
    must(await tab.useSite(domain));
  }

  /** Works on the page of the tab in front or, when that shows no form with sites, of another that does. */
  private async onPage<Value extends object>(site: LibraryId | null, step: string, work: (pin: TabPin, call: string) => Promise<Answer<Value>>): Promise<Value> {
    this.doing.set({ site, step });
    const offers = (tab: SwanArenaTab) => (tab.glance()?.site ?? null) !== null, front = this.arena.front();
    const tab = offers(front) ? front : this.arena.tabs().find(offers) ?? front, slug = tab.challenge()?.slug;
    if (!slug) throw new SiteTrouble('Open a challenge on the Arena page first.');
    if (tab.busy()) throw new SiteTrouble('The app is still working on this page. Try again when it is done.');
    this.callId = crypto.randomUUID();
    try { return must(await work({ slug, tabId: tab.id }, this.callId)); } finally { this.callId = ''; }
  }

  /** The Arena's own list. What is gone there is no longer marked as uploaded here. */
  private took(sites: ArenaSite[]): void {
    this.there.set(sites);
    for (const site of this.library.library().sites) {
      if (site.uploadedDomain && !sites.some(one => one.domain === site.uploadedDomain)) this.keepUploaded(site.id, {});
    }
  }

  /** After something went wrong halfway, so that nothing here says a site is there that is gone. The first problem is the one shown. */
  private async lookAgain(): Promise<void> {
    this.there.set(null);
    try { await this.read(); } catch (error) { console.warn('The list of sites could not be read again.', error); }
  }

  private keepUploaded(id: LibraryId, news: Pick<LibrarySite, 'uploaded' | 'uploadedMark' | 'uploadedDomain'>): void {
    const now = this.library.item(id);
    if (now?.kind !== 'site') return;
    const { uploaded: _uploaded, uploadedMark: _mark, uploadedDomain: _domain, ...rest } = now.item;
    this.library.put({ kind: 'site', item: { ...rest, ...news } });
  }
}
