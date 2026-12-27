/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The line under Write that says which site the tab's form has, with a menu to choose another. There only where the page
 *          offers sites. From SiteBar in SiteView.swift.
 * SRP/DRY check: Pass - choosing and uploading are SitesStore, a new site is made in library/items.ts.
 */
import { Component, computed, inject, input } from '@angular/core';
import type { MenuEntry, SwanTabId } from '../contracts';
import { SWAN_ARENA, SWAN_LIBRARY } from '../desk/tokens';
import { SHELF_EMOJI } from '../kit/emoji';
import { MenuComponent } from '../kit/menu.component';
import { newSite } from '../library/items';
import { siteDomain, siteTitle } from './site';
import { SiteNewsComponent } from './site-news.component';
import { SitesStore } from './sites.store';

/** Ids of the menu: "own:" and a site of the Library, "there:" and a domain or name on the Arena. */
const OWN = 'own:', THERE = 'there:';

@Component({
  selector: 'swan-site-bar',
  imports: [MenuComponent, SiteNewsComponent],
  template: `
    @if (site() !== null) {
      <div class="line"><swan-menu [entries]="entries()" [help]="help()" [disabled]="isOff()" (picked)="pick($event)"><span class="face">{{ face() }}</span></swan-menu></div>
      <swan-site-news />
    }
  `,
  styles: `
    :host { display: block; flex: none; min-width: 0; }
    .line { display: flex; min-width: 0; padding: 0 8px 5px; }
    swan-menu { min-width: 0; max-width: 260px; }
    .face { overflow: hidden; text-overflow: ellipsis; }
  `,
})
export class SiteBarComponent {
  readonly tab = input.required<SwanTabId>();

  private readonly arena = inject(SWAN_ARENA);
  private readonly library = inject(SWAN_LIBRARY);
  private readonly sites = inject(SitesStore);

  private readonly shown = computed(() => this.arena.tabs().find(tab => tab.id === this.tab()) ?? null);
  /** "" when none is chosen, null when the page offers none. */
  protected readonly site = computed(() => this.shown()?.glance()?.site ?? null);
  protected readonly isOff = computed(() => !!this.shown()?.busy() || this.sites.working() !== null);
  /** The one from before, which this form does not have yet. */
  private readonly wanted = computed(() => this.shown()?.wantsSite() ?? '');
  protected readonly face = computed(() => `${SHELF_EMOJI.site} ${this.site() || (this.wanted() ? `${this.wanted()}, not chosen yet` : 'No site')}`);
  protected readonly help = computed(() => this.site() ? `The agent in this tab can open ${this.site()}` : 'A web page of your own that the agent can open at a made-up address');

  protected readonly entries = computed((): MenuEntry[] => {
    const own = this.sites.own(), domains = new Set(own.map(one => siteDomain(one.domain)));
    const item = (id: string, label: string, disabled = false): MenuEntry => ({ kind: 'item', id, label, disabled });
    return [
      item('none', 'No Site', !this.site() && !this.wanted()), { kind: 'divider' },
      ...own.map(one => item(OWN + one.id, `${siteTitle(one)}  ${!this.sites.isThere(one) ? 'uploads it first' : this.sites.difference(one) ? `${one.domain}, not the newest` : one.domain}`)),
      // Those the Arena has that are not from here.
      ...(this.sites.onArena() ?? []).filter(there => !domains.has(there.domain)).map(there => item(THERE + (there.domain || there.name), [there.name, there.domain].filter(Boolean).join('  '))),
      { kind: 'divider' }, item('read', 'Read the Arena’s List'), item('new', 'New Site…'),
    ];
  });

  protected pick(id: string): void {
    if (id === 'none') {
      this.shown()?.forgetSite();
      if (this.site()) void this.sites.use(null, this.tab());
    } else if (id === 'read') void this.sites.refresh();
    else if (id === 'new') {
      const made = newSite();
      this.library.put({ kind: 'site', item: made });
      this.library.reveal(made.id);
    } else if (id.startsWith(THERE)) void this.sites.use(id.slice(THERE.length), this.tab());
    else {
      const own = this.sites.own().find(one => OWN + one.id === id);
      if (own) void this.sites.useOwn(own, this.tab());
    }
  }
}
