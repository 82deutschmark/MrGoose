/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Compare window. An application of its own with no tokens and no HttpClient, started by shell/start.ts; it uses kit/, core/
 *          and this folder only, so two pages never write one document.
 * SRP/DRY check: Pass - the frame only. What it shows is compared-pair.component.ts, which the Compare screen shares.
 */
import { Component, ViewEncapsulation, inject, provideBrowserGlobalErrorListeners, type ApplicationConfig } from '@angular/core';
import { DialogHostComponent } from '../kit/dialog-host.component';
import { EMOJI } from '../kit/emoji';
import { EmptyPaneComponent } from '../kit/empty-pane.component';
import { CompareWindowStore } from './compare-window.store';
import { ComparedPairComponent } from './compared-pair.component';

export const compareConfig: ApplicationConfig = { providers: [provideBrowserGlobalErrorListeners()] };

@Component({
  selector: 'swan-compare-root',
  imports: [ComparedPairComponent, DialogHostComponent, EmptyPaneComponent],
  encapsulation: ViewEncapsulation.None,
  host: { class: 'swan-root swan-compare' },
  template: `
    <swan-compared-pair [pair]="store.pair">
      <swan-empty-pane [emoji]="emoji.attempts" title="Nothing to compare yet" text="Pick an attempt under Attempts, Results or Past, then press Compare With…" />
    </swan-compared-pair>
    <swan-dialog-host />
  `,
  styles: `
    .swan-compare { display: flex; flex-direction: column; height: 100vh; }
    .swan-compare swan-compared-pair { flex: 1; }
  `,
  styleUrl: '../kit/swan.css',
})
export class CompareRoot {
  protected readonly store = inject(CompareWindowStore);
  protected readonly emoji = EMOJI;

  constructor() { document.title = 'Compare'; }
}
