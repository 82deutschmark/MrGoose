/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The line under the buttons of Write: which try the form holds and how it ended, the panel that names it, and the menu that
 *          puts an earlier try back under Write. There only while the page is on the scenario that is shown. From TryView.swift.
 * SRP/DRY check: Pass - the tries are TriesStore, the panel is try-panel.component.ts, bringing texts back is the Arena tab's own.
 */
import { Component, computed, inject, input, signal } from '@angular/core';
import type { MenuEntry, SwanTabId, Try } from '../contracts';
import { textsOfForm } from '../core/form-texts';
import { scenarioCode } from '../core/surfaces';
import { ENDING_TITLES, canName, newestVersion, tryAsAttempt, tryCode, tryEndings } from '../core/try-list';
import { SWAN_ARENA, SWAN_SITES } from '../desk/tokens';
import { EMOJI, ENDING_EMOJI } from '../kit/emoji';
import { IconComponent } from '../kit/icon.component';
import { KeyDirective } from '../kit/key.directive';
import { MenuComponent } from '../kit/menu.component';
import { NameLabelComponent } from '../kit/name-label.component';
import { PopoverComponent } from '../kit/popover.component';
import { ProblemBarComponent } from '../kit/problem-bar.component';
import { TriesStore } from './tries.store';
import { TryPanelComponent } from './try-panel.component';

const ENDINGS = Object.keys(ENDING_TITLES) as (keyof typeof ENDING_TITLES)[];
const endingsOf = (one: Try) => { const found = tryEndings(one); return ENDINGS.filter(ending => found.has(ending)); };

@Component({
  selector: 'swan-try-bar',
  imports: [IconComponent, KeyDirective, MenuComponent, NameLabelComponent, PopoverComponent, ProblemBarComponent, TryPanelComponent],
  template: `
    @if (shown(); as now) {
      <div class="line">
        <span #face class="face"><button swanKey type="button" class="name" [height]="22" [disabled]="!now.one && !now.texts.length" [title]="help()" aria-haspopup="dialog" [attr.aria-expanded]="isOpen()" (click)="isOpen.set(!isOpen())">
          @if (now.one; as one) {
            <span aria-hidden="true">{{ emoji.named }}</span><b>{{ codeOf(one) }}</b>
            @if (now.isChanged) { <span class="changed">changed</span> } @else if (one.versions.length > 1) { <span class="quiet">v{{ now.version ?? one.versions.length }}</span> }
            <span class="title">{{ one.title }}</span>
            @for (ending of endings(); track ending) { <span role="img" [attr.aria-label]="titles[ending]">{{ endingEmoji[ending] }}</span> }
          } @else { <swan-name-label [emoji]="emoji.named" text="Name This Try" /> }
        </button></span>
        @if (now.followed; as followed) { <span class="quiet next" title="What you write now goes on in the same chat and stays with this try">message {{ followed.next }}</span> }
        @if (earlier().length) {
          <swan-menu class="tries" [entries]="entries()" [disabled]="now.tab.busy()" help="Put the newest version of an earlier try back under Write" (picked)="bringBack($event)">Tries</swan-menu>
        }
      </div>
      <swan-popover [open]="isOpen()" [anchor]="face" [width]="400" (openChange)="isOpen.set($event)">
        @if (isOpen()) { <swan-try-panel [tab]="now.tab" [texts]="now.texts" [one]="now.one" (closed)="isOpen.set(false)" /> }
      </swan-popover>
    }
    @if (tries.problem(); as problem) {
      <div class="trouble"><swan-problem-bar [text]="problem" /><button type="button" class="close" aria-label="Close" title="Close" (click)="tries.forgetProblem()"><swan-icon name="cross" [size]="10" /></button></div>
    }
  `,
  styles: `
    :host { display: block; flex: none; min-width: 0; }
    .line { display: flex; align-items: center; gap: 6px; padding: 0 8px 5px; }
    .face { display: inline-flex; flex: 0 1 auto; min-width: 0; }
    .name { display: inline-flex; align-items: center; gap: 5px; min-width: 0; padding: 0 7px; }
    .name > * { flex: none; }
    .name > .title, .name > swan-name-label { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    b { font-weight: 600; font-variant-numeric: tabular-nums; }
    .quiet { color: var(--swan-quiet); }
    .changed { color: var(--swan-pending); }
    .next { white-space: nowrap; }
    .tries { margin-left: auto; }
    .trouble { display: flex; align-items: flex-start; }
    .trouble swan-problem-bar { flex: 1; min-width: 0; }
    .close { margin: 6px 8px; padding: 3px; border: 0; background: none; color: var(--swan-quiet); }
  `,
})
export class TryBarComponent {
  readonly tab = input.required<SwanTabId>();

  protected readonly tries = inject(TriesStore);
  private readonly arena = inject(SWAN_ARENA);
  private readonly sites = inject(SWAN_SITES);
  protected readonly emoji = EMOJI;
  protected readonly endingEmoji = ENDING_EMOJI;
  protected readonly titles = ENDING_TITLES;
  protected readonly codeOf = tryCode;
  protected readonly isOpen = signal(false);

  private readonly place = computed(() => {
    const tab = this.arena.tabs().find(one => one.id === this.tab()), scenario = tab?.scenario(), challenge = tab?.challenge()?.slug;
    return tab && scenario && challenge && this.tries.isRead() ? { tab, scenario, place: { challenge, scenario: scenario.id, code: scenarioCode(scenario) } } : null;
  });

  protected readonly shown = computed(() => {
    const here = this.place(), form = here?.tab.form();
    if (!here || !form || !here.tab.pageMatches()) return null;
    const { tab, scenario, place } = here, followed = this.tries.followedIn(tab), all = followed ? [] : textsOfForm(form, scenario, tab.drafts());
    // A fresh form can hold your identity already, and that is nothing to name or to call changed.
    const texts = canName(all) ? all : [], held = texts.length ? this.tries.holding(texts, tab.glance()?.site ?? null, place) : null;
    // The page shows an attempt without boxes right after you sent something, and the outcome is still yours to give.
    return { tab, texts, followed, version: held?.version ?? null, one: held?.one ?? this.tries.heldIn(tab.id)(), isChanged: !held && texts.length > 0 };
  });

  protected readonly endings = computed(() => { const one = this.shown()?.one; return one ? endingsOf(one) : []; });
  protected readonly help = computed(() => {
    const one = this.shown()?.one;
    return one ? `${tryCode(one)} ${one.title}. Click to change its name and tags or to say how it ended.` : 'Give what you wrote a short name, so you can find it and its results again';
  });
  protected readonly earlier = computed(() => { const here = this.place(); return here ? this.tries.at(here.place.challenge, here.place.code) : []; });
  protected readonly entries = computed(() => this.earlier().map((one): MenuEntry =>
    ({ kind: 'item', id: one.id, label: `${tryCode(one)}  ${one.title}  ${endingsOf(one).map(ending => ENDING_EMOJI[ending]).join('')}` })));

  /** The same way as a past attempt: into the boxes here, with what was typed kept in reach. */
  protected async bringBack(id: string): Promise<void> {
    const one = this.tries.find(id), tab = this.shown()?.tab;
    if (!one || !tab) return;
    this.tries.hold(one, tab.id);
    await tab.useAgain(tryAsAttempt(one));
    // One that is not known is left as it is, and so is a form without a choice of sites.
    const { site } = newestVersion(one), now = tab.glance()?.site ?? null;
    if (site !== undefined && now !== null && site.toLowerCase() !== now.toLowerCase()) await this.sites.use(site || null, tab.id);
  }
}
