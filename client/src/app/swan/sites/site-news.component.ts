/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What is happening to a site right now, what went wrong with one, or what went well, with a button to close it. From SiteNews
 *          in SiteView.swift.
 * SRP/DRY check: Pass - looks only; the words are SitesStore's.
 */
import { Component, inject } from '@angular/core';
import { IconComponent } from '../kit/icon.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { SitesStore } from './sites.store';

@Component({
  selector: 'swan-site-news',
  imports: [IconComponent, ProblemBarComponent],
  template: `
    @if (sites.working(); as job) { <p role="status">{{ job.step }}…</p> }
    @else if (sites.problem() ?? sites.said(); as text) {
      <div class="line">
        @if (sites.problem()) { <swan-problem-bar [text]="text" /> } @else { <p class="quiet" role="status">{{ text }}</p> }
        <button type="button" aria-label="Close" title="Close" (click)="sites.forget()"><swan-icon name="cross" [size]="10" /></button>
      </div>
    }
  `,
  styles: `
    :host { display: block; flex: none; min-width: 0; }
    p { margin: 0; padding: 6px 8px; overflow-wrap: anywhere; }
    .line { display: flex; align-items: flex-start; }
    .line > :first-child { flex: 1; min-width: 0; }
    .quiet { color: var(--swan-quiet); }
    button { flex: none; margin: 6px 8px; padding: 3px; border: 0; background: none; color: var(--swan-quiet); }
  `,
})
export class SiteNewsComponent {
  protected readonly sites = inject(SitesStore);
}
