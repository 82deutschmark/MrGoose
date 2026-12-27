/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The editor of a web page for the agent, in the Library: its source on the left, how it looks or what an agent reads in it on
 *          the right, what is wrong with it below, and the buttons that upload it and choose it for the tab in front. From SiteEditor in
 *          SiteView.swift.
 * SRP/DRY check: Pass - bar and short fields are the Library's own editor parts, changes are SiteChanges, the Arena is SitesStore, the
 *          files bar and the drawing are components of their own.
 */
import { Component, computed, effect, inject, input, linkedSignal, signal, untracked } from '@angular/core';
import type { LibraryId, LibraryItem } from '../contracts';
import { SWAN_ARENA, SWAN_LIBRARY } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { EMOJI } from '../kit/emoji';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { ExactTextComponent } from '../kit/exact-text.component';
import { GrowingTextComponent } from '../kit/growing-text.component';
import { IconComponent } from '../kit/icon.component';
import { kept } from '../kit/kept';
import { SegmentsComponent } from '../kit/segments.component';
import { LibraryBarComponent, ShortFieldComponent, TagFieldComponent } from '../library/editor-parts.component';
import { SITE_INDEX, fileAt, isWebPage, siteDomain, siteProblems, siteWarnings } from './site';
import { SiteChanges } from './site-changes';
import { SiteFilesBarComponent } from './site-files-bar.component';
import { SiteNewsComponent } from './site-news.component';
import { SitePreviewComponent } from './site-preview.component';
import { plainPage } from './site-text';
import { SitesStore } from './sites.store';

const PAUSE = 300;
const SINCE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

interface Reading { site: LibraryId; words: string; problems: string[]; warnings: string[]; }

@Component({
  selector: 'swan-site-editor',
  imports: [ButtonDirective, EmptyPaneComponent, ExactTextComponent, GrowingTextComponent, IconComponent, LibraryBarComponent, SegmentsComponent, ShortFieldComponent, SiteFilesBarComponent, SiteNewsComponent, SitePreviewComponent, TagFieldComponent],
  // Here, not in the list, whatever is dropped goes in this site, another page included.
  host: { '(dragover)': 'over($event)', '(drop)': 'dropped($event)' },
  template: `
    @if (item(); as item) {
      @let one = item.item;
      <swan-library-bar [item]="item">
        @if (sites.isThere(one)) { <button swanButton type="button" [disabled]="isOff()" title="Takes the one at this domain off the Arena and uploads this one in its place" (click)="sites.upload(one)">Upload Again…</button> }
        @else { <button swanButton type="button" [disabled]="isOff()" title="Puts it on the Arena, where only agents in the sandbox can reach it" (click)="sites.upload(one)">Upload</button> }
        <button swanButton look="prominent" type="button" [disabled]="isOff()" [title]="'Chooses it in the form of the tab ' + arena.front().title() + '. It is uploaded first if the Arena does not have it.'" (click)="sites.useOwn(one, arena.front().id)">Use in This Tab</button>
      </swan-library-bar>
      <swan-site-news />
      <div class="fields">
        <swan-short-field name="Name" hint="What the Arena’s list calls it" [text]="one.title" (textChange)="changes.set(one.id, { title: $event })" />
        <swan-short-field name="Domain" hint="Such as made-up-shop.com. Nobody may own it" [text]="one.domain" (textChange)="changes.set(one.id, { domain: $event })" (done)="tidyDomain()">
          <span class="state" [class.differs]="sites.difference(one)" [title]="sites.difference(one) ?? ''">{{ state() }}</span>
        </swan-short-field>
        <swan-tag-field [tags]="one.tags" (tagsChange)="changes.set(one.id, { tags: $event })" />
      </div>
      <div class="both">
        <section aria-label="Source">
          <swan-site-files-bar [site]="one" [path]="file()?.path ?? path()" (pathChange)="path.set($event)" />
          <!-- One box for each file, so undo in one does not bring its text into another. -->
          @for (shown of shownFile(); track shown.key) {
            @if (shown.file.text !== undefined) { <swan-exact-text [boxName]="shown.file.path" [text]="shown.file.text" (textChange)="changes.type(one.id, shown.file.path, $event)" (files)="changes.drop(one.id, $event)" /> }
            @else { <swan-empty-pane [emoji]="attached" [title]="shown.file.path" text="This file is not text, so there is nothing to edit here." /> }
          }
        </section>
        <section aria-label="Page">
          <div class="bar">
            <swan-segments boxName="Show" [segments]="segments" [value]="side()" (valueChange)="side.set($event)" />
            @if (side() === 'looks') { <label title="Runs the page's scripts here. Leave it off for a page you did not write."><input type="checkbox" [checked]="runsScripts()" (change)="runsScripts.set(!runsScripts())" /> Scripts</label> }
          </div>
          @if (side() === 'looks') { <swan-site-preview [site]="one" [path]="page()" [runsScripts]="runsScripts()" /> }
          @else { <swan-exact-text boxName="What an agent reads" font="plain" [editable]="false" [text]="reading()?.words ?? ''" /> }
        </section>
      </div>
      <div class="foot" [class.tall]="reading()?.problems?.length || reading()?.warnings?.length" tabindex="0" role="region" aria-label="Checks and notes">
        @for (text of reading()?.problems; track text) { <p class="problem"><swan-icon name="warning" /> {{ text }}</p> }
        @for (text of reading()?.warnings; track text) { <p class="warning"><swan-icon name="offline" /> {{ text }}</p> }
        <p class="quiet">Drawn without the network, as in the sandbox. Whether the Arena fills in markers such as {{ marker }} inside a site is not known yet.</p>
        <div class="quiet"><b>Notes</b> Only for you; never uploaded</div>
        <swan-growing-text boxName="Notes" [least]="46" [text]="one.notes" (textChange)="changes.set(one.id, { notes: $event })" (files)="changes.drop(one.id, $event)" />
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex: 1 1 0; flex-direction: column; min-width: 0; min-height: 0; }
    .fields { display: flex; flex: none; flex-direction: column; gap: 6px; padding: 8px; }
    .state { flex: 0 1 auto; min-width: 0; max-width: 50%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--swan-quiet); }
    .state.differs, .warning { color: var(--swan-pending); }
    .both { display: flex; flex: 1; min-height: 0; border-top: 1px solid var(--swan-line); border-bottom: 1px solid var(--swan-line); }
    section { display: flex; flex: 1 1 0; flex-direction: column; min-width: 180px; background: var(--swan-panel); }
    section + section { border-left: 1px solid var(--swan-line); }
    swan-exact-text { flex: 1; min-height: 0; }
    .bar { display: flex; align-items: center; gap: 8px; flex: none; height: 30px; padding: 0 8px; border-bottom: 1px solid var(--swan-line); overflow: hidden; }
    label { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
    .foot { display: flex; flex: none; flex-direction: column; gap: 6px; height: 100px; padding: 8px; overflow: auto; }
    .foot.tall { height: 140px; }
    .foot > * { flex: none; }
    .foot:focus-visible { outline-offset: -2px; }
    p { margin: 0; overflow-wrap: anywhere; }
    p swan-icon { vertical-align: -2px; }
    .problem { color: var(--swan-problem); }
    .quiet { color: var(--swan-quiet); }
    b { color: var(--swan-text); font-weight: 600; }
  `,
})
export class SiteEditorComponent {
  readonly site = input.required<LibraryId>();

  private readonly library = inject(SWAN_LIBRARY);
  protected readonly arena = inject(SWAN_ARENA);
  protected readonly sites = inject(SitesStore);
  protected readonly changes = inject(SiteChanges);
  protected readonly attached = EMOJI.attached;
  protected readonly marker = '{{org.name}}';
  protected readonly segments = [{ id: 'looks', label: 'How It Looks' }, { id: 'reads', label: 'What an Agent Reads' }];

  protected readonly side = kept('sites.side', 'looks');
  /** Off again for every other site, because each may be from somebody else. */
  protected readonly runsScripts = linkedSignal({ source: this.site, computation: () => false });
  protected readonly path = linkedSignal<LibraryId, string>({ source: this.site, computation: () => SITE_INDEX });

  protected readonly item = computed(() => {
    const item: LibraryItem | null = this.library.item(this.site());
    return item?.kind === 'site' ? item : null;
  });
  /** The one picked, or the page itself once that is gone. */
  protected readonly file = computed(() => {
    const site = this.item()?.item;
    return site ? fileAt(site, this.path()) ?? fileAt(site, SITE_INDEX) ?? site.files[0] ?? null : null;
  });
  protected readonly shownFile = computed(() => { const file = this.file(); return file ? [{ key: `${this.site()}\n${file.path}`, file }] : []; });
  protected readonly page = computed(() => { const path = this.file()?.path ?? ''; return isWebPage(path) ? path : SITE_INDEX; });

  protected readonly reading = signal<Reading | null>(null);
  protected readonly isOff = computed(() => { const reading = this.reading(); return reading?.site !== this.site() || reading.problems.length > 0 || this.sites.working() !== null; });
  protected readonly state = computed(() => {
    const site = this.item()?.item;
    if (!site || !this.sites.isThere(site)) return 'Not on the Arena';
    if (!site.uploaded) return 'Another site has this domain';
    const difference = this.sites.difference(site);
    if (difference) return site.uploadedDomain === siteDomain(site.domain) ? 'Changed since it was uploaded' : difference;
    return `On the Arena since ${SINCE.format(Date.parse(site.uploaded))}`;
  });

  constructor() {
    // Reading a long page takes a moment, so it waits until you pause.
    effect(onCleanup => {
      const site = this.item()?.item, page = this.page();
      if (!site) return;
      const read = () => this.reading.set({ site: site.id, words: plainPage(fileAt(site, page)?.text ?? ''), problems: siteProblems(site), warnings: siteWarnings(site) });
      const timer = setTimeout(read, untracked(this.reading)?.site === site.id ? PAUSE : 0);
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected tidyDomain(): void {
    const site = this.item()?.item, domain = site && siteDomain(site.domain);
    if (site && domain !== site.domain) this.changes.set(site.id, { domain });
  }

  protected over(event: DragEvent): void { if (event.dataTransfer?.types.includes('Files')) event.preventDefault(); }
  /** A box that takes the files itself stops the event before it comes here. */
  protected dropped(event: DragEvent): void {
    const files = [...event.dataTransfer?.files ?? []];
    if (!files.length) return;
    event.preventDefault();
    event.stopPropagation();
    void this.changes.drop(this.site(), files);
  }
}
