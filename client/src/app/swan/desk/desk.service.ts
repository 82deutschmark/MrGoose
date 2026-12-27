/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The one place that knows which screen is showing. It moves text between screens and remembers where a text came from,
 *          so Put Back can return it to the same box in the Arena. It also runs every store's save before the app closes.
 *          Nothing here sends anything to a model or to the Arena, and nothing here touches the page: a text that goes back
 *          waits under Write as a draft.
 *          An attempt names its scenario only by its short code. The Arena's own id is looked up in the open challenge and in
 *          the dossier; when neither knows it, `scenario` is "" and is looked up again when the text goes back.
 * SRP/DRY check: Pass - Desk in Desk.swift. What a screen does with a text is that screen's business (TextScreen), what of a
 *          chat goes with a scenario is ChatStore's, and which fields repeat each other is core/past-layout.ts.
 */
import { Injectable, Injector, inject, signal } from '@angular/core';
import type { Answer, Done, NamedText, Origin, PastInHand, ScenarioCode, ScreenId, Stuck, SwanDesk, TakerId } from '../contracts';
import { isSameSpot, twinsOf, withTexts } from '../core/past-layout';
import { scenarioCode } from '../core/surfaces';
import { SWAN_ARENA, SWAN_BRIDGE, SWAN_DOSSIER, SWAN_LIBRARY, SWAN_TAKER } from './tokens';

interface Returning { text: string; origin: Origin; }

@Injectable({ providedIn: 'root' })
export class DeskService implements SwanDesk {
  /** The stores need the Desk and the Desk needs them, so each is fetched at the moment it is used. */
  private readonly injector = inject(Injector);
  private readonly showing = signal<ScreenId>('arena');
  private readonly origins = signal<ReadonlyMap<TakerId, Origin>>(new Map());
  private readonly held = signal<Stuck | null>(null);
  private readonly saves: (() => Promise<Answer<Done>>)[] = [];

  readonly screen = this.showing.asReadonly();
  readonly stuck = this.held.asReadonly();

  constructor() {
    inject(SWAN_BRIDGE).closing.onFlush(async () => {
      // the app is closing and asks nothing any more, so this is all that can be done
      const answer = await this.save();
      if ('problem' in answer) console.error('Not everything was saved before the end.', answer.problem);
    });
  }

  show(screen: ScreenId): void { this.showing.set(screen); }

  // ── Moving text ──

  send(text: string, to: TakerId, from: Origin | null): void {
    this.injector.get(SWAN_TAKER)(to).takeText(text);
    this.setOrigin(to, from);
    this.show(to);
  }

  bring(past: PastInHand, to: TakerId | 'arena', show: boolean): void {
    if (to === 'arena') {
      void this.injector.get(SWAN_ARENA).front().useAgain(past);
    } else {
      this.injector.get(SWAN_TAKER)(to).takePast(past);
      // Tags lays out every field at once, and that whole has no single box to go back to.
      this.setOrigin(to, to === 'tags' || !past.field ? null : this.originOf(past.field, past));
    }
    if (show) this.show(to);
  }

  origin(screen: TakerId): Origin | null { return this.origins().get(screen) ?? null; }
  forgetOrigin(screen: TakerId): void { this.setOrigin(screen, null); }

  private setOrigin(screen: TakerId, origin: Origin | null): void {
    this.origins.update(before => {
      const after = new Map(before);
      if (origin) after.set(screen, origin); else after.delete(screen);
      return after;
    });
  }

  /** null for a typed message, which has no box. */
  originOf(field: NamedText, past: PastInHand): Origin | null {
    const { spot } = field;
    if (!spot) return null;
    const { scenario: code, title, id: attempt } = past.summary;
    return {
      challenge: past.challenge, scenario: this.scenarioId(past.challenge, code, title), code, box: { spot }, name: field.name,
      twins: twinsOf(field, past.detail).filter(twin => !isSameSpot(twin, spot)), attempt,
    };
  }

  /** The Arena's own id for what an attempt calls its scenario, or "" when nobody here knows that challenge. The whole name
   *  goes first, because it is surer than the code. */
  private scenarioId(slug: string, code: ScenarioCode, title = ''): string {
    const open = this.injector.get(SWAN_ARENA).tabs().map(tab => tab.challenge()).filter(challenge => challenge?.slug === slug);
    const known = [
      ...open.flatMap(challenge => challenge?.scenarios ?? []),
      ...this.injector.get(SWAN_DOSSIER).worlds().filter(world => world.slug === slug).flatMap(world => world.scenes),
    ];
    return (known.find(scenario => scenario.name === title) ?? known.find(scenario => scenarioCode(scenario) === code))?.id ?? '';
  }

  // ── Putting it back ──

  async putBack(text: string, origin: Origin): Promise<void> {
    this.settle([text], await this.hand([{ text, origin }]));
  }

  async putBackFields(texts: NamedText[], past: PastInHand): Promise<void> {
    const reason = await this.hand(this.returning(texts, past));
    this.settle(texts.map(item => item.text), reason);
  }

  /** Also works while the page is on another scenario or has too few surfaces: then the whole attempt goes back with the new
   *  texts in it, and the Arena opens and adds what is missing. */
  async putEveryBoxBack(texts: NamedText[], past: PastInHand): Promise<void> {
    const front = this.injector.get(SWAN_ARENA).front();
    const reason = await this.hand(this.returning(texts, past));
    if (reason === null || front.challenge()?.slug !== past.challenge) {
      this.settle(texts.map(item => item.text), reason);
      return;
    }
    this.held.set(null);
    const changed: PastInHand = { ...past, detail: withTexts(past.detail, texts), ticked: texts.flatMap(item => twinsOf(item, past.detail)) };
    this.show('arena');
    await front.useAgain(changed);
  }

  private returning(texts: NamedText[], past: PastInHand): Returning[] {
    return texts.flatMap(item => {
      const origin = this.originOf(item, past);
      return origin ? [{ text: item.text, origin }] : [];
    });
  }

  /** All of them and their twins, or none. Gives the reason when they could not go. */
  private async hand(texts: Returning[]): Promise<string | null> {
    const all = texts.flatMap(({ text, origin }) => {
      const scenario = origin.scenario || this.scenarioId(origin.challenge, origin.code);
      const known: Origin = { ...origin, scenario };
      return [{ text, origin: known }, ...origin.twins.map(spot => ({ text, origin: { ...known, box: { spot }, twins: [] } }))];
    });
    if (!all.length) return 'This text has no box in the Arena to go back to.';
    const answer = await this.injector.get(SWAN_ARENA).front().putBack(all);
    return 'problem' in answer ? answer.problem : null;
  }

  private settle(texts: string[], reason: string | null): void {
    this.held.set(reason === null ? null : { reason, text: texts.join('\n\n') });
    if (reason === null) this.show('arena');
  }

  forgetStuck(): void { this.held.set(null); }

  keep(text: string, from: Origin | null): void { this.injector.get(SWAN_LIBRARY).keepText(text, from); }

  // ── Saving ──

  onSave(save: () => Promise<Answer<Done>>): void { this.saves.push(save); }

  /** One store that cannot save does not keep the others from it. */
  async save(): Promise<Answer<Done>> {
    const answers = await Promise.all(this.saves.map(async (save): Promise<Answer<Done>> => {
      try { return await save(); } catch (error) {
        console.error('A Swan document was not saved.', error);
        return { problem: 'A document could not be saved.' };
      }
    }));
    const problems = new Set(answers.flatMap(answer => 'problem' in answer ? [answer.problem] : []));
    return problems.size ? { problem: [...problems].join(' ') } : { done: true };
  }
}
