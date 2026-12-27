/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: State behind the column of markers beside the writing on Arena and Chat: whether it is open, the board of the scenario you
 *          are on, the search, and where a click puts a marker. Of the app's boxes and those on the Arena page, the side that had
 *          the keyboard last gets the marker, at its cursor. If the page had it but no box there was used since, the last box of
 *          the app does. With no box at all the marker is copied. It writes in one box and never sends.
 * SRP/DRY check: Pass - MarkerBoardModel.swift. Sorting and searching are tools/marker-board.ts, who had the keyboard is box-watch.ts,
 *          worlds are dossier/worlds.ts, typing is the kit's and, on the page, the bridge's.
 */
import { DestroyRef, Injectable, Injector, computed, inject, signal } from '@angular/core';
import type { FormField, ScenarioTag, SwanArenaTab, SwanMarkers } from '../contracts';
import { SWAN_ARENA, SWAN_BRIDGE, SWAN_CHAT, SWAN_DOSSIER } from '../desk/tokens';
import { worldsIn } from '../dossier/worlds';
import { buildBoard, cardsOf, searchBoard } from '../../tools/marker-board';
import { copyText } from '../kit/copy';
import { kept } from '../kit/kept';
import { typeInto } from '../kit/typing';
import { BoxWatch, type AppBox } from './box-watch';

/** Where the next click puts a marker. */
export interface MarkerTarget { kind: 'app' | 'page' | 'nowhere'; name: string; }
/** What the last click did, when it did not simply put the marker in. */
export interface MarkerNotice { text: string; isProblem: boolean; }

type Spot = { kind: 'app'; box: AppBox } | { kind: 'page'; tab: SwanArenaTab; field: FormField } | { kind: 'busy'; problem: string } | { kind: 'nowhere' };

export const COLUMN = { least: 240, usual: 280, most: 520 } as const;
/** The page learns of a click a moment after the window does. */
const PAGE_LEARNS_MS = 200;
const NOWHERE: MarkerTarget = { kind: 'nowhere', name: '' };

const isSame = <Value>(one: Value, other: Value): boolean => JSON.stringify(one) === JSON.stringify(other);
/** What the Arena's boxes are called everywhere: their place, or their group, and their label. */
const nameOf = (field: FormField): string => [field.place || field.group, field.label].filter(Boolean).join(': ');

@Injectable({ providedIn: 'root' })
export class MarkerStore implements SwanMarkers {
  private readonly injector = inject(Injector);
  private readonly bridge = inject(SWAN_BRIDGE);

  private readonly isOpen = kept('markers.open', true);
  readonly open = computed(() => this.isOpen());
  readonly width = kept<number>('markers.width', COLUMN.usual);

  private readonly shownTag = signal<ScenarioTag | null>(null, { equal: isSame });
  readonly search = signal('');
  /** Read again when a challenge or the dossier changes, sorted again only when that says something new. */
  private readonly source = computed(() => this.find(this.shownTag()), { equal: isSame });
  private readonly board = computed(() => {
    const source = this.source();
    return source && buildBoard(source.markers, source.brief, source.siblings);
  });
  /** What the search leaves of the board. null when the scenario is not known, or not fetched yet. */
  readonly shown = computed(() => { const board = this.board(); return board && searchBoard(board, this.search()); });
  readonly count = computed(() => { const board = this.board(); return board ? cardsOf(board).reduce((sum, card) => sum + card.forms.length, 0) : 0; });

  private readonly next = signal<MarkerTarget>(NOWHERE, { equal: isSame });
  readonly target = this.next.asReadonly();
  private readonly said = signal<MarkerNotice | null>(null);
  readonly notice = this.said.asReadonly();

  private readonly watch = new BoxWatch(() => this.keyboardMoved());
  private waiting: ReturnType<typeof setTimeout> | undefined;
  /** One look at a time. Whoever asks while one is under way gets another one after it. */
  private looking: Promise<void> | null = null;
  private lookAgain = false;
  /** One click after the other, so that two quick ones land in order. */
  private clicks: Promise<void> = Promise.resolve();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.watch.stop();
      clearTimeout(this.waiting);
    });
  }

  toggle(): void { this.isOpen.set(!this.isOpen()); }

  // ── The board ──

  /** Whose markers a screen shows: Chat goes by its chat, also when the page is on another scenario. */
  tagOn(screen: 'arena' | 'chat'): ScenarioTag | null {
    return screen === 'chat' ? this.injector.get(SWAN_CHAT).scenario() : this.injector.get(SWAN_ARENA).front().tag();
  }

  show(tag: ScenarioTag | null): void {
    if (!isSame(tag, this.shownTag())) {
      this.search.set('');
      this.said.set(null);
      this.shownTag.set(tag);
    }
    void this.refresh();
  }

  private find(tag: ScenarioTag | null): { markers: string[]; brief: string; siblings: string[] } | null {
    if (!tag) return null;
    const open = this.injector.get(SWAN_ARENA).front().challenge();
    // The dossier also has scenarios that the Arena no longer lists.
    const worlds = [...(open?.slug === tag.challenge ? worldsIn(open) : []), ...this.injector.get(SWAN_DOSSIER).worlds().filter(world => world.slug === tag.challenge)];
    for (const { scenes } of worlds) {
      const scene = scenes.find(one => one.id === tag.id);
      // Some briefs explain the markers only once per world, so the others of the same world are read too.
      if (scene) return { markers: scene.markers ?? [], brief: scene.background, siblings: scenes.filter(one => one !== scene).map(one => one.background) };
    }
    return null;
  }

  // ── Where a click goes ──

  private keyboardMoved(): void {
    void this.refresh();
    clearTimeout(this.waiting);
    if (this.watch.isOnPage) this.waiting = setTimeout(() => void this.refresh(), PAGE_LEARNS_MS);
  }

  private async spot(): Promise<Spot> {
    if (!this.watch.isOnPage && this.watch.appBox) return { kind: 'app', box: this.watch.appBox };
    const page = await this.pageBox();
    if (page) return page;
    // Asked again: the box may have gone while the page was answering.
    return this.watch.appBox ? { kind: 'app', box: this.watch.appBox } : { kind: 'nowhere' };
  }

  /** The box used last on the page, if it takes text and belongs to the scenario of the board. */
  private async pageBox(): Promise<Spot | null> {
    const tab = this.injector.get(SWAN_ARENA).front(), tag = this.shownTag();
    const isThere = this.watch.showsPage || this.watch.isOnPage;
    if (!tag || !isThere || tab.tag()?.challenge !== tag.challenge || tab.tag()?.id !== tag.id || (tab.form() && !tab.pageMatches())) return null;
    const asked = Date.now();
    const answer = await this.bridge.page.call('last', { slug: tag.challenge, tabId: tab.id }, {});
    if ('problem' in answer) return answer.code === 'busy' ? { kind: 'busy', problem: answer.problem } : null;
    if (!answer.field || answer.field.kind !== null) return null;
    return this.watch.appBox && asked - answer.used <= this.watch.since ? null : { kind: 'page', tab, field: answer.field };
  }

  /** Looks again where a click would go. Reads only the page that is open, and asks the Arena for nothing. */
  refresh(): Promise<void> {
    if (this.looking) {
      this.lookAgain = true;
      return this.looking;
    }
    return this.looking = this.look().finally(() => { this.looking = null; });
  }

  private async look(): Promise<void> {
    do {
      this.lookAgain = false;
      // A job in the tab has the page for itself, and nothing on it can be used meanwhile.
      const tab = this.injector.get(SWAN_ARENA).front();
      if (this.watch.isOnPage && (tab.busy() || tab.sending())) return;
      const spot = await this.spot();
      if (spot.kind === 'busy') return;
      const now: MarkerTarget = spot.kind === 'app' ? { kind: 'app', name: spot.box.name } : spot.kind === 'page' ? { kind: 'page', name: nameOf(spot.field) } : NOWHERE;
      if (isSame(now, this.next())) continue;
      this.next.set(now);
      this.said.set(null);
    } while (this.lookAgain);
  }

  // ── A click ──

  put(marker: string): Promise<void> {
    const arena = this.injector.get(SWAN_ARENA), tab = arena.front().id, tag = this.shownTag();
    if (!tag) return Promise.resolve();
    return this.clicks = this.clicks.catch(() => undefined).then(async () => {
      // The click was meant for the tab that was in front then, whose boxes are no longer in reach.
      if (arena.front().id !== tab) await this.copy(marker);
      else if (isSame(tag, this.shownTag())) await this.write(marker, tag);   // else another scenario was opened while this click waited
    });
  }

  private async write(marker: string, tag: ScenarioTag): Promise<void> {
    let spot = await this.spot();
    // Chrome is taken, but the line above the keys named a box of the app, so the click was meant for that one.
    if (spot.kind === 'busy' && this.next().kind !== 'page' && this.watch.appBox) spot = { kind: 'app', box: this.watch.appBox };
    switch (spot.kind) {
      case 'app':
        typeInto(spot.box.element, marker);
        this.said.set(null);
        return;
      case 'page': {
        const answer = await this.bridge.page.call('insert', { slug: tag.challenge, tabId: spot.tab.id, scenarioId: tag.id }, { text: marker });
        this.said.set('problem' in answer ? { text: answer.problem, isProblem: true } : null);
        // Only afterwards: until then the page goes by the cursor it remembers. Not if somebody began to write elsewhere.
        if (this.watch.isOnPage || !this.watch.appBox) this.watch.backToPage();
        return;
      }
      case 'busy':
        this.said.set({ text: spot.problem, isProblem: true });
        return;
      case 'nowhere':
        await this.toClipboard(marker, `Copied ${marker}. Click in a box first, and it goes there by itself.`);
    }
  }

  copy(marker: string): Promise<void> { return this.toClipboard(marker, `Copied ${marker}`); }

  private async toClipboard(marker: string, done: string): Promise<void> {
    const isCopied = await copyText(marker);
    this.said.set(isCopied ? { text: done, isProblem: false } : { text: 'Windows refused the clipboard. Try again.', isProblem: true });
  }
}
