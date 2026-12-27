/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The model drawer under Write: which saved chat belongs to a scenario, what is ticked and typed in each tab, and asking. A chat
 *          keeps the model it began with, so another main model begins a chat of its own; the old one stays under Chat.
 * SRP/DRY check: Pass - ArenaDrawer and its half of ArenaModel in ArenaDrawer.swift. Asking, stopping and saving are chat.store.ts.
 */
import { Injectable, inject, signal } from '@angular/core';
import type { ChatAttachment, Conversation, SwanArenaTab, SwanTabId } from '../contracts';
import { scenarioCode } from '../core/surfaces';
import { kept } from '../kit/kept';
import { ModelsStore } from '../models/models.store';
import { isSameModel } from '../models/roles';
import { ChatArenaStore } from './chat-arena.store';
import { ChatStore } from './chat.store';

export interface DrawerTicks {
  /** The operator's own tick at Brief, and the chat it was made for. Without one, only a new chat is sent the brief. */
  brief: { chat: string | null; isOn: boolean } | null;
  /** Unticked once it has been sent, because the chat remembers it. */
  result: boolean;
  text: boolean;
  message: string;
  /** The last question as it was typed, in case no answer comes. */
  asked: { chat: string; question: string } | null;
}
const START: DrawerTicks = { brief: null, result: false, text: true, message: '', asked: null };

@Injectable({ providedIn: 'root' })
export class DrawerStore {
  private readonly chat = inject(ChatStore);
  private readonly models = inject(ModelsStore);
  private readonly arena = inject(ChatArenaStore);
  /** The saved chat of each scenario, "{challenge}|{scenario}", so its answers are still here tomorrow. */
  private readonly chats = kept<Record<string, string>>('chat.arenaChats', {});
  private readonly ticks = signal<ReadonlyMap<SwanTabId, DrawerTicks>>(new Map());

  of(tab: Pick<SwanArenaTab, 'id'>): DrawerTicks { return this.ticks().get(tab.id) ?? START; }
  change(tab: SwanArenaTab, more: Partial<DrawerTicks>): void { this.ticks.update(all => new Map(all).set(tab.id, { ...this.of(tab), ...more })); }

  private keyOf(tab: SwanArenaTab): string { const tag = tab.tag(); return tag ? `${tag.challenge}|${tag.id}` : ''; }
  /** Null until something was asked here, and again once that chat is deleted under Chat. */
  chatOf(tab: SwanArenaTab): Conversation | null { const id = this.chats()[this.keyOf(tab)]; return id ? this.chat.find(id) : null; }
  startOver(tab: SwanArenaTab): void {
    const { [this.keyOf(tab)]: _, ...rest } = this.chats();
    this.chats.set(rest);
  }

  /** The chat the next question goes to. Null when it begins a new one. */
  private next(tab: SwanArenaTab): Conversation | null {
    const chat = this.chatOf(tab), main = this.models.main();
    return chat && (!main || isSameModel(chat.model ?? null, main)) ? chat : null;
  }
  sendsBrief(tab: SwanArenaTab): boolean {
    const next = this.next(tab), { brief } = this.of(tab);
    return brief && brief.chat === (next?.id ?? null) ? brief.isOn : !next?.messages.length;
  }
  tickBrief(tab: SwanArenaTab, isOn: boolean): void { this.change(tab, { brief: { chat: this.next(tab)?.id ?? null, isOn } }); }

  hasResult(tab: SwanArenaTab): boolean {
    const scenario = tab.scenario(), last = scenario && tab.attempts().find(one => one.summary.scenario === scenarioCode(scenario));
    return !!last && tab.detailOf(last.summary.id) !== null;
  }

  /** Sends the message with whatever is ticked. Only the operator's own model sees it; the Arena does not. */
  ask(tab: SwanArenaTab): void {
    const scenario = tab.scenario(), tag = tab.tag(), { message, text, result } = this.of(tab), box = tab.currentBox();
    if (!scenario || !tag || this.chat.busy() !== null || !message.trim()) return;
    const seen: ChatAttachment[] = this.sendsBrief(tab) ? tab.attachments(['brief']) : [];
    if (text && box !== null) seen.push({ kind: 'boxes', name: tab.nameOf(box), text: `The text I am working on, for ${tab.nameOf(box)}:\n${tab.textOf(box)}` });
    if (result) seen.push(...tab.attachments(['result']));
    const id = this.next(tab)?.id ?? this.chat.begin(scenarioCode(scenario), tag);
    this.chats.set({ ...this.chats(), [this.keyOf(tab)]: id });
    this.arena.askedIn(id, tab.id);
    if ('problem' in this.chat.ask(id, message, seen)) return;   // nothing was sent, so nothing is cleared
    this.change(tab, { asked: { chat: id, question: message }, message: '', brief: null, result: false });
  }
}
