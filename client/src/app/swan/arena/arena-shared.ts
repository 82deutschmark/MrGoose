/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What the Arena's tabs have in common. A KnownChallenge is what was read of one challenge, once however many tabs have it
 *          open. ArenaShared is what belongs to all tabs: how the screen is laid out, whether the Arena asked to slow down, and
 *          who wants to hear of attempts and challenges.
 * SRP/DRY check: Pass - ArenaShared.swift and DrawerMemory. Nothing here asks the Arena.
 */
import { Injectable, inject, signal } from '@angular/core';
import type { Challenge, ChallengeSlug, PastAttempt, RawAttempt, RunDetail, SwanArena } from '../contracts';
import { fromPage } from '../core/attempt-detail';
import { SWAN_BRIDGE } from '../desk/tokens';
import { kept } from '../kit/kept';

type AttemptsListener = Parameters<SwanArena['onAttempts']>[0];
type ChallengeListener = Parameters<SwanArena['onChallenge']>[0];

export class KnownChallenge {
  readonly challenge = signal<Challenge | null>(null);
  /** Newest first. */
  readonly attempts = signal<PastAttempt[]>([]);
  readonly hasMore = signal(true);
  readonly details = new Map<string, RunDetail>();
  /** Pages of attempts read so far. */
  pages = 0;
  /** The newest attempts were asked for once without a button, whatever the answer was. */
  wasAsked = false;
  /** The reading under way. Another tab waits for it instead of asking too. */
  reading: Promise<unknown> | null = null;

  constructor(readonly slug: ChallengeSlug) {}
}

@Injectable({ providedIn: 'root' })
export class ArenaShared {
  /** Chrome is on a screen of its own, so its page is not shown in the app too. */
  readonly isApart = inject(SWAN_BRIDGE, { optional: true })?.twoScreens === true;
  readonly showsPage = signal(!this.isApart);
  readonly simple = kept('arena.simple', true);
  readonly panelWidth = kept('arena.panelWidth', 340);
  readonly drawerOpen = kept('arena.drawerOpen', false);
  readonly drawerHeight = kept('arena.drawerHeight', 280);
  /** The Arena said that there were too many requests. Only a button asks it for anything again. */
  isSlowed = false;

  private readonly known = new Map<ChallengeSlug, KnownChallenge>();
  private readonly attemptListeners: AttemptsListener[] = [];
  private readonly challengeListeners: ChallengeListener[] = [];

  /** For work on the page that the operator should see. On two screens they see it already. */
  showPage(): void { if (!this.isApart) this.showsPage.set(true); }

  challenge(slug: ChallengeSlug): KnownChallenge {
    const known = this.known.get(slug) ?? new KnownChallenge(slug);
    this.known.set(slug, known);
    return known;
  }

  /** A challenge no tab has open is read afresh when one comes back to it. */
  forgetAllBut(slugs: ReadonlySet<ChallengeSlug>): void {
    for (const slug of this.known.keys()) if (!slugs.has(slug)) this.known.delete(slug);
  }

  onAttempts(listener: AttemptsListener): void { this.attemptListeners.push(listener); }
  onChallenge(listener: ChallengeListener): void { this.challengeListeners.push(listener); }

  knows(known: KnownChallenge, challenge: Challenge): void {
    known.challenge.set(challenge);
    this.tell(this.challengeListeners, listener => listener(challenge));
  }

  /** The newest page. What was read before is kept, and an attempt that was pending gets its result. */
  tookNewest(known: KnownChallenge, raw: RawAttempt[], more: boolean): void {
    const found = this.takeIn(known, raw), ids = new Set(found.map(one => one.summary.id)), before = known.attempts();
    if (before.some(one => ids.has(one.summary.id))) {
      known.attempts.set([...found, ...before.filter(one => !ids.has(one.summary.id))]);
      return;
    }
    // Nothing in common, so older ones may be missing in between. Reading on starts from here.
    known.attempts.set(found);
    known.pages = 1;
    known.hasMore.set(more);
  }

  /** The page after `page`. False when another tab read it meanwhile. */
  tookOlder(known: KnownChallenge, page: number, raw: RawAttempt[], more: boolean): boolean {
    const found = this.takeIn(known, raw);
    if (known.pages !== page - 1) return false;
    // New attempts push older ones to the next page, so the same one can arrive twice.
    const have = new Set(known.attempts().map(one => one.summary.id));
    known.attempts.update(all => [...all, ...found.filter(one => !have.has(one.summary.id))]);
    known.pages = page;
    known.hasMore.set(more);
    return true;
  }

  private takeIn(known: KnownChallenge, raw: RawAttempt[]): PastAttempt[] {
    const challenge = known.challenge();
    if (!challenge) return [];
    const read = raw.map(one => ({ ...fromPage(one, challenge), raw: one }));
    for (const { attempt, detail } of read) known.details.set(attempt.summary.id, detail);
    this.tell(this.attemptListeners, listener => listener(read, known.slug));
    return read.map(one => one.attempt);
  }

  /** One listener that fails does not keep the others from hearing it. */
  private tell<Listener>(listeners: Listener[], call: (listener: Listener) => void): void {
    for (const listener of listeners) try { call(listener); } catch (error) { console.error('Something could not take in what the Arena gave.', error); }
  }
}
