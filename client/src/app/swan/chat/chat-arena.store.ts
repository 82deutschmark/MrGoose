/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Chat and the scenario in the Arena: which chat belongs to it, what the assistant may see and has not seen yet, an answer's texts
 *          into the page's boxes, and having mended what the Arena would refuse in them. Everything goes through the tab the question
 *          was asked in. It fills in boxes only; nothing here can press Send or asks the Arena for anything by itself.
 * SRP/DRY check: Pass - the chat half of Desk.swift and ArenaContext.swift. Asking is chat.store.ts, filling is the tab's, and which box a
 *          text is for is core/fillings.ts.
 */
import { Injectable, Injector, computed, inject, signal } from '@angular/core';
import type { AttachmentKind, ChatMessage, FieldId, Filling, FormField, Origin, Scenario, ScenarioTag, SwanArenaTab, SwanTabId } from '../contracts';
import { fillingsInBlocks } from '../core/fillings';
import { markupOf } from '../core/markup';
import { fieldId, fieldNames, formProblems, scenarioCode, tagOf } from '../core/surfaces';
import { SWAN_ARENA, SWAN_BRIDGE, SWAN_DESK } from '../desk/tokens';
import { kept } from '../kit/kept';
import { KINDS, isSameScenario, mayMendAgain, mendByItself, mendWhenAsked, problemsNear, unseen } from './conversations';
import { ChatStore } from './chat.store';

/** The boxes are read again before a question, but it does not wait longer than this for them. */
const READ_PATIENCE = 1000;
const TURN_PATIENCE = 10_000, TURN_STEP = 200;
const pause = (time: number) => new Promise<void>(resolve => setTimeout(resolve, time));

@Injectable({ providedIn: 'root' })
export class ChatArenaStore {
  private readonly injector = inject(Injector);
  private readonly chat = inject(ChatStore);

  /** What an assistant may see of the scenario. */
  readonly sees = kept<AttachmentKind[]>('chat.sees', KINDS);
  /** Whether what an answer writes for the page's boxes goes into them by itself. Sending is never part of it. */
  readonly fillsPage = kept('chat.fillsPage', true);
  /** Chrome is on a screen of its own, so its page is not beside the conversation too. */
  readonly isApart = inject(SWAN_BRIDGE, { optional: true })?.twoScreens === true;
  /** The Arena page beside the conversation. */
  readonly showsPage = this.isApart ? signal(false) : kept('chat.showsPage', true);
  /** A question is being put together. */
  readonly isAsking = signal(false);
  /** The tab each chat was last asked in. The question is about that tab, and so is its answer, whichever is in front by then. */
  private readonly asked = new Map<string, SwanTabId>();

  private get arena() { return this.injector.get(SWAN_ARENA); }
  readonly tab = computed<SwanArenaTab>(() => this.arena.front());
  /** Whether the Arena has the open chat's scenario, so that what an assistant sees is about the right one. */
  readonly isOnScenario = computed(() => isSameScenario(this.chat.scenario(), this.tab().tag()));
  readonly problems = computed(() => problemsOf(this.tab()));
  readonly boxes = computed(() => {
    const tab = this.tab(), form = tab.form(), scenario = tab.scenario();
    return tab.pageMatches() && form && scenario ? fieldNames(form, scenario) : [];
  });
  readonly isBusy = computed(() => this.tab().busy());

  field(id: FieldId): FormField | null { return this.tab().form()?.fields.find(field => fieldId(field) === id) ?? null; }
  originOf(id: FieldId, tab = this.tab()): Origin | null {
    const challenge = tab.challenge(), scenario = tab.scenario();
    return challenge && scenario && tab.pageMatches() ? { challenge: challenge.slug, scenario: scenario.id, code: scenarioCode(scenario), box: { field: id }, name: tab.nameOf(id), twins: [] } : null;
  }

  // ── Which chat ──

  /** Opening Chat goes on with the scenario that is open in the Arena. */
  match(): void {
    const now = this.chat.current(), open = this.tab().tag();
    if (now?.messages.length && now.scenario && open && !isSameScenario(now.scenario, open)) this.goOn(open);
  }

  private goOn(scenario: ScenarioTag): void {
    const last = this.chat.listed().find(chat => chat.messages.length && isSameScenario(chat.scenario, scenario));
    if (last) this.chat.selection.set(last.id); else this.chat.newChat();
  }

  /** Picking a scenario in Chat: the page follows, and its newest chat opens, or a new one. */
  work(scenario: Scenario): void {
    const tab = this.tab(), challenge = tab.challenge(), now = this.chat.current();
    if (!challenge) return;
    const tag = tagOf(challenge, scenario);
    void tab.pick(scenario.id);
    this.chat.isFree.set(false);
    if (!now?.messages.length) return;
    // A chat about nothing in particular becomes one about this scenario.
    if (!now.scenario) this.chat.tie(tag); else if (!isSameScenario(now.scenario, tag)) this.goOn(tag);
  }

  /** A chat was opened: a tab that is on its scenario already comes to the front, rather than taking this one away from its own. */
  follow(tag: ScenarioTag | null): void {
    if (!tag || isSameScenario(tag, this.tab().tag())) return;
    const there = this.arena.tabs().find(tab => isSameScenario(tab.tag(), tag));
    if (there) this.arena.toFront(there.id); else if (tag.challenge === this.tab().challenge()?.slug) void this.tab().pick(tag.id);
  }

  noScenario(): void {
    this.chat.newChat();
    this.chat.isFree.set(true);
  }

  // ── Asking ──

  /** Sends what is in the message box, with what the assistant may see and has not seen yet. */
  async ask(): Promise<void> {
    if (!this.chat.canSend() || this.isAsking()) return;
    this.isAsking.set(true);
    const id = this.chat.selection(), tab = this.tab(), scenario = this.chat.scenario(), isOnScenario = this.isOnScenario();
    this.asked.set(id, tab.id);
    try {
      if (isOnScenario) await Promise.race([tab.readBoxes(), pause(READ_PATIENCE)]);
      if (this.chat.selection() !== id) return;
      const seen = isOnScenario && isSameScenario(tab.tag(), scenario) ? unseen(tab.attachments(this.sees()), this.chat.current()?.messages ?? []) : [];
      await this.chat.send(this.injector.get(SWAN_DESK).origin('chat'), seen, scenario);
    } finally { this.isAsking.set(false); }
  }

  /** For the drawer, which asks for a tab of its own. */
  askedIn(chat: string, tab: SwanTabId): void { this.asked.set(chat, tab); }

  /** The button beside the list of what is wrong. */
  readonly canMend = computed(() => this.chat.busy() === null && !this.isAsking() && this.chat.picked() !== null && this.isOnScenario());
  mend(): void {
    if (!this.canMend()) return;
    this.chat.addToDraft(mendWhenAsked(this.problems()));
    void this.ask();
  }

  // ── Filling in ──

  /** For the buttons under an answer. The tab says by itself what went wrong. */
  put(fillings: Filling[]): void {
    if (!this.isApart) this.showsPage.set(true);
    void this.tab().putInPage(fillings, true);
  }

  /** Puts a complete answer's texts in the boxes, then has the assistant mend what the Arena would refuse in them, twice at most. */
  async fillFrom(answer: ChatMessage, id: string): Promise<void> {
    const asked = this.asked.get(id), tab = asked === undefined ? this.tab() : this.arena.tabs().find(one => one.id === asked);
    const isStillOn = () => isSameScenario(this.chat.find(id)?.scenario, tab?.tag());
    // That tab was closed. The answer keeps its own buttons.
    if (!tab || !this.fillsPage() || !isStillOn()) return;
    const scenario = tab.scenario(), fillings = scenario ? fillingsInBlocks(markupOf(answer.text), tab.pageMatches() ? tab.form() : null, scenario) : [];
    if (!fillings.length) return;
    if (!this.isApart && this.injector.get(SWAN_DESK).screen() === 'chat' && tab.id === this.tab().id) this.showsPage.set(true);
    // Whatever the page is doing has its turn first.
    for (let waited = 0; waited < TURN_PATIENCE && tab.busy(); waited += TURN_STEP) await pause(TURN_STEP);
    if (tab.busy() || !isStillOn()) return;
    const filled = await tab.putInPage(fillings, true), form = tab.form();
    if ('problem' in filled || !form) return;
    const wrong = problemsNear(filled.boxes, form, problemsOf(tab)), messages = this.chat.find(id)?.messages ?? [];
    if (!wrong.length || !mayMendAgain(messages) || this.chat.busy() !== null) return;
    this.chat.ask(id, mendByItself(wrong), unseen(tab.attachments(this.sees()), messages));
  }
}

/** What the Arena would refuse in the form on the page. */
function problemsOf(tab: SwanArenaTab) {
  const form = tab.form(), scenario = tab.scenario();
  return tab.pageMatches() && form?.fields.length && scenario ? formProblems(form, scenario) : [];
}
