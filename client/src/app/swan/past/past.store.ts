/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The attempt the operator is working from. It stays from screen to screen until it is let go, with the changes made to its
 *          fields, and it can come in by itself when that is ticked and nothing of the operator's own is lost by it. SWAN_PAST for the
 *          rest of the layout. Nothing here sends anything: an attempt goes into a text box, or under Write as drafts.
 * SRP/DRY check: Pass - PastModel.swift without its list, which is past-attempts.store.ts. Laying out is core/past-layout.ts, moving and
 *          origins are the Desk's.
 */
import { Injectable, Injector, computed, inject, signal } from '@angular/core';
import type { Answer, NamedText, PastAttempt, PastInHand, RunDetail, ScreenId, StoredAttempt, SwanPast, TakerId } from '../contracts';
import { fieldsOf, isSameSpot, longestField, withTexts } from '../core/past-layout';
import { boxFor, fieldId } from '../core/surfaces';
import { TAKER_IDS } from '../desk/screens';
import { SWAN_ARENA, SWAN_DESK, SWAN_DIALOGS, SWAN_LIBRARY, SWAN_SHELL, SWAN_TAKER } from '../desk/tokens';
import { kept } from '../kit/kept';
import { PastAttemptsStore } from './past-attempts.store';
import { isAt, promptOf } from './past-rules';

type Target = TakerId | 'arena';
interface Brought {
  attempt: PastAttempt;
  /** The field that went into the screen's one box. Missing where a chip never replaces what is there. */
  field?: NamedText;
  since: string;
  /** That text was already changed by the operator, so nothing may replace it by itself. */
  isYours: boolean;
}
/** Both by the screen's id. */
interface Memory {
  /** Never pulled in there by itself: what was brought in before, and what was already there when another one was chosen. */
  passed: Partial<Record<Target, string[]>>;
  /** What each screen was given last. */
  brought: Partial<Record<Target, Brought>>;
}

/** Screens with one box whose text a chip replaces. */
const WITH_BOX: readonly TakerId[] = ['transform', 'mix', 'tone', 'scripts', 'tape'];
/** These still hold their text after a restart. The others are empty and may take any. */
const LASTING: readonly TakerId[] = ['transform', 'mix', 'tone', 'scripts', 'tags'];

export const isSameField = (one: NamedText | undefined | null, other: NamedText | undefined | null): boolean =>
  !!one && !!other && one.name === other.name && (one.spot && other.spot ? isSameSpot(one.spot, other.spot) : !one.spot && !other.spot);

@Injectable({ providedIn: 'root' })
export class PastStore implements SwanPast {
  private readonly injector = inject(Injector);
  private readonly store = inject(PastAttemptsStore);
  readonly attempts = this.store.list;

  private readonly hand = signal<PastInHand | null>(null);
  readonly inHand = this.hand.asReadonly();
  /** The fields of the attempt in hand, each once. */
  readonly fields = computed(() => { const hand = this.hand(); return hand ? fieldsOf(hand.detail) : []; });
  /** The fields that hold the operator's own text in place of what was sent. */
  private changed: NamedText[] = [];
  private readonly bringProblem = signal<string | null>(null);
  readonly problem = computed(() => this.bringProblem() ?? this.store.fileProblem());

  private readonly ticked = kept('past.byItself', false);
  /** "Pull in my newest by itself". */
  readonly byItself = () => this.ticked();
  private readonly memory = kept<Memory>('past.memory', { passed: {}, brought: {} });

  private readonly wantsList = signal<ScreenId | null>(null);
  /** The screen whose list the shortcut wants open. Its Past button takes this up. */
  readonly asked = this.wantsList.asReadonly();
  /** Goes up with each attempt that is being read, so a slower one before it is dropped. */
  private pulls = 0;
  private isPulling = false;

  constructor() {
    const { passed, brought } = this.memory();
    this.memory.set({ passed, brought: Object.fromEntries(LASTING.flatMap(screen => (brought[screen] ? [[screen, brought[screen]]] : []))) });
    void this.store.whenRead().then(() => this.offerHere());
    // Not while the other stores are still being made.
    queueMicrotask(() => {
      this.injector.get(SWAN_SHELL).keys([{ key: 'o', ctrl: true, shift: true, alt: false, inText: true, run: () => this.openList() }]);
      this.injector.get(SWAN_ARENA, null)?.onAttempts(attempts => this.learn(attempts.map(({ attempt, detail }) => ({ attempt, detail }))));
    });
  }

  // ── the list ──

  async refresh(): Promise<void> {
    await this.store.refresh();
    this.offerHere();
  }

  /** The Arena screen has just read these from the page. */
  private learn(found: StoredAttempt[]): void {
    const hand = this.hand(), now = hand?.summary.outcome === 'Pending' && found.find(one => one.attempt.summary.id === hand.summary.id);
    // It may have been judged since it was brought in. What was sent is the same as ever, so the texts stay as they were changed.
    if (hand && now) this.hand.set({ ...hand, summary: now.attempt.summary, detail: { ...now.detail, sent: hand.detail.sent } });
    this.store.remember(found);
    void this.store.whenRead().then(() => this.offerHere());
  }

  detail(attempt: PastAttempt): Promise<Answer<RunDetail>> { return this.store.detail(attempt); }

  // ── bringing one in ──

  async bring(attempt: PastAttempt, to: Target, field?: NamedText): Promise<void> {
    this.bringProblem.set(null);
    const mine = this.startPull(), detail = await this.detail(attempt);
    if (mine !== this.pulls) return;
    this.isPulling = false;
    if (!('problem' in detail)) return this.take({ ...attempt, detail, field }, to, false);
    this.bringProblem.set(detail.problem);
    this.desk.show(to);   // its strip says so
  }

  /** Everything that was sent, as a prompt of the Library, which is then shown. */
  async keep(attempt: PastAttempt): Promise<void> {
    const detail = await this.detail(attempt);
    if ('problem' in detail) {
      await this.injector.get(SWAN_DIALOGS).ask({ title: 'This attempt was not kept', text: detail.problem, buttons: [{ id: 'ok', label: 'OK' }] });
      return;
    }
    const library = this.injector.get(SWAN_LIBRARY), item = promptOf(attempt, detail);
    library.put({ kind: 'prompt', item });
    library.reveal(item.id);
  }

  bringInHand(past: PastInHand, to: Target): void {
    this.pulls++;
    this.isPulling = false;
    this.bringProblem.set(null);
    this.take(past, to, false);
  }

  private startPull(): number { this.isPulling = true; return ++this.pulls; }

  private take(past: PastInHand, to: Target, byItself: boolean): void {
    const field = past.field ?? longestField(past.detail) ?? undefined;
    // Only Chat has a use for an attempt without text: it also takes the outcome and the judge's notes.
    if (!field && to !== 'chat') {
      if (byItself) return;
      this.bringProblem.set('This attempt holds no text.');
      this.desk.show(to);   // its strip says so
      return;
    }
    const hand = { ...past, field };
    this.hand.set(hand);
    this.changed = [];
    this.give(hand, to, byItself);
  }

  private give(hand: PastInHand, to: Target, byItself: boolean): void {
    const attempt: PastAttempt = { summary: hand.summary, challenge: hand.challenge };
    this.pass(attempt, to, byItself);
    // A screen without a single box gets all the fields.
    const field = this.boxOf(to) === null ? undefined : hand.field;
    const isYours = field ? this.isChanged(field) : this.changed.length > 0;
    this.remember(to, { attempt, field, since: new Date().toISOString(), isYours });
    this.desk.bring(hand, to, !byItself);
  }

  /** Another field of the attempt in hand. */
  work(on: NamedText, screen: Target): void {
    this.keepChanges(screen);
    const before = this.hand();
    if (!before) return;
    const field = this.fields().find(one => isSameField(one, on)) ?? on, hand: PastInHand = { ...before, field };
    this.hand.set(hand);
    if (screen === 'arena') {
      // A box with a text in it is only shown. Filling it again would undo what was changed there.
      if (!this.showInArena(field, hand)) void this.desk.putBackFields([field], hand);
    } else if (WITH_BOX.includes(screen)) {
      // Pressing the chip of what is there already must not undo changes to it.
      if (!isSameField(this.heldField(screen), field) || !this.boxOf(screen)) this.give(hand, screen, false);
    } else {
      // These lay out a whole attempt when it is brought in, so here only the one text is added. Beside other blocks in Tags it is part
      // of a whole that has no single box to go back to.
      this.desk.send(field.text, screen, screen === 'tags' && !this.taker(screen).isUntouched() ? null : this.desk.originOf(field, hand));
    }
  }

  /** Goes to the box of a past text, if there is something in it. */
  private showInArena(field: NamedText, hand: PastInHand): boolean {
    const tab = this.injector.get(SWAN_ARENA).front(), challenge = tab.challenge(), form = tab.form();
    const open = challenge?.scenarios.find(scenario => scenario.id === form?.scenario);
    if (!challenge || !form || !open || !field.spot || !isAt(hand, open, challenge)) return false;
    const box = boxFor(field.spot, form, open);
    if (!box || !tab.textOf(fieldId(box))) return false;
    tab.showPane('write');
    tab.jumpTo(fieldId(box));
    return true;
  }

  letGo(): void {
    // Closing a message is not letting go of the attempt behind it.
    if (this.bringProblem()) this.bringProblem.set(null);
    else if (this.store.fileProblem()) this.store.forgetProblem();
    else {
      this.hand.set(null);
      this.changed = [];
    }
  }

  // ── what the screens hold ──

  private get desk() { return this.injector.get(SWAN_DESK); }
  private taker(screen: TakerId) { return this.injector.get(SWAN_TAKER)(screen); }
  private isTaker(screen: ScreenId): screen is TakerId { return TAKER_IDS.some(id => id === screen); }

  /** The text a chip would replace on this screen. null where nothing is replaced, such as on Tape while texts go to another place. */
  private boxOf(screen: Target): string | null {
    if (screen === 'arena' || !WITH_BOX.includes(screen) || !this.isTaker(screen)) return null;
    const taker = this.taker(screen), text = taker.currentText?.() ?? null;
    return screen === 'tape' && !text && !taker.isUntouched() ? null : text;
  }

  /** Whether a newer attempt may replace what the screen holds. */
  private mayReplace(screen: TakerId): boolean {
    const text = this.boxOf(screen), isUntouched = this.taker(screen).isUntouched();
    if (!text) return isUntouched;
    // Sent there from the Arena on purpose, even if it is the same text as an attempt that was pulled in.
    if (this.cameFromPage(screen)) return false;
    const brought = this.memory().brought[screen];
    if (brought?.isYours) return false;
    // After a restart a screen may no longer know that its text was pulled in. With Mix it is not asked again, because the words picked
    // there are the operator's work and only Mix knows of them.
    return isUntouched || screen !== 'mix' && text === brought?.field?.text;
  }
  private cameFromPage(screen: TakerId): boolean { const origin = this.desk.origin(screen); return !!origin && 'field' in origin.box; }

  /** The field of the attempt in hand that this screen's box holds, with the text it was given or that was last kept. */
  private heldField(screen: TakerId): NamedText | null {
    const hand = this.hand(), brought = this.memory().brought[screen];
    if (!hand || !brought?.field || this.boxOf(screen) === null || brought.attempt.summary.id !== hand.summary.id) return null;
    // Another text may have been sent there since.
    const now = this.desk.origin(screen), then = this.desk.originOf(brought.field, hand);
    return JSON.stringify([now?.box, now?.attempt]) === JSON.stringify([then?.box, then?.attempt]) ? brought.field : null;
  }

  private isChanged(field: NamedText): boolean { return this.changed.some(one => isSameField(one, field)); }

  /** Keeps changes to its fields with the attempt in hand, so they are there when one comes back to a field. The screen one is on goes
   *  last, so its text wins when two hold the same field. */
  private keepChanges(last: Target): void {
    for (const screen of WITH_BOX) if (screen !== last) this.keepFrom(screen);
    if (last !== 'arena') this.keepFrom(last);
  }

  private keepFrom(screen: TakerId): void {
    const hand = this.hand(), field = this.heldField(screen), text = this.boxOf(screen);
    if (!hand || !field || !text || text === field.text) return;
    const fresh = { ...field, text };
    this.hand.set({ ...hand, detail: withTexts(hand.detail, [fresh]), field: isSameField(hand.field, field) ? fresh : hand.field });
    if (!this.isChanged(field)) this.changed.push(field);
    // So a later change on another screen is not undone by this one.
    this.remember(screen, { ...this.memory().brought[screen]!, field: fresh, isYours: true });
  }

  private remember(screen: Target, brought: Brought): void {
    const memory = this.memory();
    this.memory.set({ ...memory, brought: { ...memory.brought, [screen]: brought } });
  }

  // ── by itself ──

  setByItself(isOn: boolean): void {
    this.ticked.set(isOn);
    this.offerHere();
  }

  offer(screen: TakerId): void { if (this.desk.screen() === screen) this.offerHere(); }

  /** Pulls in the newest attempt at the scenario open in the Arena, if nothing of the operator's own is lost by it. */
  private offerHere(): void {
    const screen = this.byItself() && !this.isPulling ? this.desk.screen() : null, newest = screen && this.wantedOn(screen);
    if (!screen || !newest || !this.isTaker(screen)) return;
    if (this.hand()?.summary.id === newest.summary.id) {
      // The one worked from goes along to the next screen with its changes.
      this.keepChanges(screen);
      this.give(this.hand()!, screen, true);
    } else void this.pull(newest, screen);
  }

  private async pull(newest: PastAttempt, screen: TakerId): Promise<void> {
    const mine = this.startPull(), detail = await this.detail(newest);
    if (mine !== this.pulls) return;
    this.isPulling = false;
    // One may have typed or gone elsewhere while it was being read. Then another screen may want one.
    if (this.desk.screen() !== screen || this.wantedOn(screen)?.summary.id !== newest.summary.id) return this.offerHere();
    if (!('problem' in detail)) this.take({ ...newest, detail }, screen, true);
  }

  /** The attempt this screen should get by itself. */
  private wantedOn(screen: ScreenId): PastAttempt | null {
    if (!this.isTaker(screen) || !this.taker(screen).pullsByItself || !this.mayReplace(screen)) return null;
    const tab = this.injector.get(SWAN_ARENA).front(), challenge = tab.challenge(), scenario = tab.scenario();
    const newest = challenge && scenario && this.attempts().find(attempt => isAt(attempt, scenario, challenge));
    if (!newest || this.memory().passed[screen]?.includes(newest.summary.id)) return null;
    // A scenario that was only opened to look at must not push out the attempt one is working from. A new attempt there may.
    const last = this.memory().brought[screen];
    if (this.boxOf(screen) && last && !isAt(last.attempt, scenario, challenge) && Date.parse(newest.summary.date ?? '') > Date.parse(last.since) === false) return null;
    // All screens share the one in hand, so it cannot be swapped while there is work on it, here or on another screen.
    const hand = this.hand();
    if (hand && hand.summary.id !== newest.summary.id && (this.changed.length || TAKER_IDS.some(one => this.isInUse(one)))) return null;
    return newest;
  }

  /** While a screen holds the attempt in hand with changes. Notes, and what was added to a tape, are finished. */
  private isInUse(screen: TakerId): boolean {
    if (screen === 'notes' || !this.isTaker(screen) || screen === 'tape' && this.boxOf(screen) === null) return false;
    if (this.memory().brought[screen]?.attempt.summary.id !== this.hand()?.summary.id) return false;
    // Since then it was sent a text from the Arena, which has nothing to do with the attempt.
    return !this.cameFromPage(screen) && !this.mayReplace(screen);
  }

  /** After an older one was brought in, only an attempt made later may come in by itself, on any screen. */
  private pass(attempt: PastAttempt, screen: Target, byItself: boolean): void {
    const memory = this.memory(), passed = { ...memory.passed };
    const add = (where: Target, id: string) => { passed[where] = [...new Set([...(passed[where] ?? []), id])]; };
    add(screen, attempt.summary.id);
    const newest = this.attempts().find(one => one.challenge === attempt.challenge && one.summary.scenario === attempt.summary.scenario);
    if (!byItself && newest && newest.summary.id !== attempt.summary.id) for (const taker of TAKER_IDS) add(taker, newest.summary.id);
    this.memory.set({ ...memory, passed });
  }

  // ── the shortcut, also in the app's menu ──

  /** Whether the screen that shows has a Past button. */
  canOpenList(): boolean { const screen = this.desk.screen(); return screen === 'arena' || this.isTaker(screen); }
  openList(): void {
    if (!this.canOpenList()) return;
    const screen = this.desk.screen();
    if (screen === 'arena') this.injector.get(SWAN_ARENA).front().showPane('write');   // its Past button is there
    this.wantsList.set(screen);
    // If no button took it up, for example with no challenge open, it must not open the list much later.
    setTimeout(() => this.wantsList.set(null), 500);
  }
  taken(): void { this.wantsList.set(null); }
}
