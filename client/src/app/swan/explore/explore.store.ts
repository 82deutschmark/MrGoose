/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Looking around in the made-up worlds, as the main window knows it: which live copies the main process has, at most
 *          three and one for each scenario, how far a reading of every page is and what happened last in each, and why a copy
 *          could not be made. What a copy hands over to be kept, a page that was seen or the pages of a site, goes from here
 *          into explored.json, and the main process hears how that went. SWAN_EXPLORE for the Explore buttons and the
 *          assistants' tools. Ported from the copies half of ExploreModel.swift.
 * SRP/DRY check: Pass - state only. The copies, their sites and the reading are the main process's (electron/swan/world.cjs);
 *          what is kept is explored.store.ts. The window that shows a copy is not here: it talks to the main process itself.
 */
import { Injectable, computed, inject, signal } from '@angular/core';
import type { Answer, Done, WorldCopy, WorldFound, WorldPage, WorldReader, WorldSpot } from '../contracts';
import { spotId } from '../core/explored';
import { SWAN_BRIDGE } from '../desk/tokens';
import { ExploredStore } from './explored.store';
import type { NoteToKeep, SwanExplore } from './swan-explore';

const isLive = (copy: WorldCopy): boolean => copy.state.kind === 'opening' || copy.state.kind === 'open';

@Injectable({ providedIn: 'root' })
export class ExploreStore implements SwanExplore {
  private readonly world = inject(SWAN_BRIDGE).world;
  private readonly explored = inject(ExploredStore);

  private readonly byId = signal<ReadonlyMap<string, WorldCopy>>(new Map());
  readonly copies = this.byId.asReadonly();
  readonly live = computed(() => [...this.byId().values()].filter(isLive).sort((one, other) => one.began.localeCompare(other.began)));
  private readonly reasons = signal<ReadonlyMap<string, string>>(new Map());
  readonly refused = this.reasons.asReadonly();
  /** What was taken to be kept, by its id, so that nothing is kept twice when it comes both by itself and on asking. */
  private readonly taken = new Set<string>();

  constructor() {
    this.world.onState(copy => this.heard(copy));
    this.world.onGone(({ spot }) => this.byId.update(copies => without(copies, spot)));
    this.world.onFound(found => void this.keepFound(found));
    void this.start();
  }

  /** The copies that are open already, and what was found while nobody listened. */
  private async start(): Promise<void> {
    const copies = await this.world.states();
    // a copy that was heard of in the meantime is newer than this answer
    if (!('problem' in copies)) for (const copy of copies) if (!this.byId().has(spotId(copy.spot))) this.heard(copy);
    const waiting = await this.world.waiting();
    if (!('problem' in waiting)) for (const found of waiting) await this.keepFound(found);
  }

  private heard(copy: WorldCopy): void { this.byId.update(copies => new Map(copies).set(spotId(copy.spot), copy)); }

  private refuse(id: string, reason: string | null): void {
    this.reasons.update(reasons => (reason === null ? without(reasons, id) : new Map(reasons).set(id, reason)));
  }

  // ── copies ──

  copyOf(spot: WorldSpot): WorldCopy | null { return this.byId().get(spotId(spot)) ?? null; }
  isLive(spot: WorldSpot): boolean { const copy = this.copyOf(spot); return copy !== null && isLive(copy); }

  async open(spot: WorldSpot): Promise<Answer<WorldCopy>> {
    this.refuse(spotId(spot), null);
    const copy = await this.world.open(spot);
    if (!('problem' in copy)) this.heard(copy);
    return copy;
  }

  async renew(spot: WorldSpot): Promise<void> {
    const copy = await this.open(spot);
    if ('problem' in copy) this.refuse(spotId(spot), copy.problem);
  }

  async close(spot: WorldSpot): Promise<void> {
    const id = spotId(spot);
    this.refuse(id, null);
    await this.world.close({ spot: id });
  }

  // ── looking ──

  read(spot: WorldSpot, request: { site?: string; path?: string; reader?: WorldReader; withNumbers?: boolean } = {}): Promise<Answer<WorldPage>> {
    return this.world.read({ spot: spotId(spot), ...request });
  }

  press(spot: WorldSpot, request: { site?: string; ref: string; reader?: WorldReader }): Promise<Answer<WorldPage>> {
    return this.world.press({ spot: spotId(spot), ...request });
  }

  // ── keeping what was found ──

  saveSeen(spot: WorldSpot, site?: string): Promise<Answer<Done>> { return this.world.saveSeen({ spot: spotId(spot), ...(site === undefined ? {} : { site }) }); }
  readAll(spot: WorldSpot, sites?: string[]): Promise<Answer<Done>> { return this.world.readAll({ spot: spotId(spot), ...(sites === undefined ? {} : { sites }) }); }
  stopReading(spot: WorldSpot): Promise<Answer<Done>> { return this.world.stopReading({ spot: spotId(spot) }); }

  async takeOutcome(spot: WorldSpot, site: string): Promise<string | null> {
    const outcome = await this.world.takeOutcome({ spot: spotId(spot), site });
    return 'problem' in outcome ? null : outcome.told;
  }

  async keep(note: NoteToKeep, spot: WorldSpot): Promise<Answer<{ spots: WorldSpot[] }>> {
    const world = await this.world.mark({ spot: spotId(spot) });
    if ('problem' in world) return world;
    return this.explored.keepNote(note, spot, world.sites, world.mark);
  }

  /** Something a copy found: into the file, and then the main process hears whether it is there. */
  private async keepFound(found: WorldFound): Promise<void> {
    if (this.taken.has(found.id)) return;
    this.taken.add(found.id);
    const kept = found.pages ? await this.explored.keepPages(found.pages, found.isWhole, found.spot, found.sites, found.mark)
      : await this.explored.keepNote(found.note, found.spot, found.sites, found.mark);
    await this.world.kept({ id: found.id, ...('problem' in kept ? { problem: kept.problem } : {}) });
  }
}

function without<Value>(map: ReadonlyMap<string, Value>, key: string): ReadonlyMap<string, Value> {
  if (!map.has(key)) return map;
  const next = new Map(map);
  next.delete(key);
  return next;
}
