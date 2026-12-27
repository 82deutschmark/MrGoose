/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Under the list of sites: how many of the Arena's ten places are taken, and by which sites, with a way to free one. The list
 *          is read only when it is opened for the first time or when Read Again is pressed. Taking a site off asks first.
 * SRP/DRY check: Pass - ArenaSitesBar in SiteView.swift. Everything done on the page is SWAN_SITES, which also asks the operator.
 */
import { Component, computed, inject, signal } from '@angular/core';
import { SWAN_SITES } from '../desk/tokens';
import { ButtonDirective } from '../kit/button.directive';
import { PopoverComponent } from '../kit/popover.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';

/** As many custom sites as the Arena takes. */
const PLACES = 10;

@Component({
  selector: 'swan-arena-sites',
  imports: [ButtonDirective, PopoverComponent, ProblemBarComponent],
  template: `
    <span #face><button swanButton type="button" [disabled]="!!sites.working() && !isOpen()" (click)="toggle()">{{ sites.onArena() ? sites.onArena()!.length + ' of ' + places + ' on the Arena' : 'On the Arena' }}</button></span>
    <swan-popover [open]="isOpen()" [anchor]="face" [width]="320" (openChange)="isOpen.set($event)">
      @if (isOpen()) {
        <div class="list">
          @if (sites.working(); as job) { <p class="quiet" role="status">{{ job.step }}</p> }
          <swan-problem-bar [text]="sites.problem()" />
          @if (sites.onArena(); as all) {
            @for (site of all; track site.domain + site.name) {
              <div class="site">
                <span class="name" [title]="site.name">{{ site.name }}<small>{{ [site.domain, site.state].filter(isThere).join(', ') }}</small></span>
                <button swanButton type="button" [disabled]="!site.domain || !!sites.working()" (click)="remove(site.domain)">Remove…</button>
              </div>
            } @empty { <p class="quiet">The Arena has none of your sites.</p> }
            <p class="quiet">{{ free() }}</p>
          }
          <button swanButton type="button" [disabled]="!!sites.working()" (click)="sites.refresh()">Read Again</button>
        </div>
      }
    </swan-popover>
  `,
  styles: `
    :host { display: block; flex: none; padding: 8px; border-top: 1px solid var(--swan-line); }
    .list { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 12px; }
    .site { display: flex; align-items: center; gap: 8px; width: 100%; }
    .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    small { display: block; overflow: hidden; text-overflow: ellipsis; color: var(--swan-quiet); font-size: 11px; }
    p { margin: 0; }
    .quiet { color: var(--swan-quiet); }
  `,
})
export class ArenaSitesComponent {
  protected readonly sites = inject(SWAN_SITES);
  protected readonly isOpen = signal(false);
  protected readonly places = PLACES;
  protected readonly isThere = Boolean;
  protected readonly free = computed(() => {
    const left = PLACES - (this.sites.onArena()?.length ?? 0);
    return left > 0 ? `Room for ${left} more.` : 'All places are taken.';
  });

  protected toggle(): void {
    this.isOpen.update(isOpen => !isOpen);
    if (this.isOpen() && !this.sites.onArena()) void this.sites.refresh();
  }

  /** Closed first, so the question does not come up over it. */
  protected remove(domain: string): void {
    this.isOpen.set(false);
    void this.sites.remove(domain);
  }
}
