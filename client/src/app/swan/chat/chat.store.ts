/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The chats: the list, the open one, what is in the message box, asking, stopping and saving. One chat is answered at a time in
 *          the whole app, the Arena's drawer included. Kept in data/swan/chats.json. Nothing here can reach the Arena.
 * SRP/DRY check: Pass - ChatModel.swift. The Arena's part is chat-arena.store.ts, who is asked and in what order is ModelsStore, the
 *          rules are conversations.ts, when to write is SavedDocument, which Library and Past use as well.
 */
import { Injectable, Injector, computed, inject, signal } from '@angular/core';
import type { Answer, AnswerPart, AskHandle, ChatAttachment, ChatMessage, ChatPicture, Conversation, Done, ModelChoice, Origin, PastInHand, ScenarioTag, SwanChat, SwanTabId, TextScreen } from '../contracts';
import { scenarioCode } from '../core/surfaces';
import { storyOf } from '../core/past-layout';
import { SWAN_ARENA, SWAN_BRIDGE, SWAN_DESK } from '../desk/tokens';
import { kept } from '../kit/kept';
import { SavedDocument } from '../library/saved-document';
import { ModelsStore } from '../models/models.store';
import { NEW_TITLE, STOPPED, areChats, isSameScenario, newConversation, savedChats, titleFor } from './conversations';
import { ChatArenaStore } from './chat-arena.store';
import { DrawerStore } from './drawer.store';
import { MOST_PICTURES, newPicture, type NewPicture } from './new-pictures';

/** From this message on, answers in that chat are about a text from another screen, and go back to that text's own box. */
interface Brought { chat: string; from: number; origin: Origin | null; }
interface Question { text: string; seen: ChatAttachment[]; pictures: ChatPicture[]; }

const ONLY_TEXT = 'Claude Code gets text only here. Pick a model of your own, or take the pictures out.';
const NOBODY = 'Pick an assistant below the message box.';
const ANOTHER = 'Chat is answering something else. You can ask when it is done.';

@Injectable({ providedIn: 'root' })
export class ChatStore implements SwanChat, TextScreen {
  private readonly bridge = inject(SWAN_BRIDGE);
  private readonly injector = inject(Injector);

  private readonly chats = signal<Conversation[]>([newConversation()]);
  readonly conversations = this.chats.asReadonly();
  readonly selection = signal(this.chats()[0].id);
  readonly current = computed(() => this.find(this.selection()));
  /** Chats another screen has begun. They join the list with their first message. */
  private readonly held = signal<ReadonlySet<string>>(new Set());
  readonly listed = computed(() => this.chats().filter(chat => chat.messages.length || !this.held().has(chat.id)));

  private readonly draftText = signal('');
  readonly draft = this.draftText.asReadonly();
  /** Pictures waiting to go with the next message. */
  readonly pictures = signal<NewPicture[]>([]);
  /** The next new chat is not about the scenario in the Arena. */
  readonly isFree = signal(false);
  readonly asWritten = kept('chat.asWritten', false);

  /** The chat being answered, since when, and the model that has to be loaded first. */
  readonly busy = signal<string | null>(null);
  readonly began = signal(0);
  readonly loading = signal<ModelChoice | null>(null);
  private readonly asking = signal<string | null>(null);
  readonly problem = computed(() => this.asking() ?? this.file.problem());
  private handle: AskHandle | null = null;

  /** What was pulled into the message box last, and whether it holds something from another screen. */
  private readonly pulled = signal('');
  private hasBrought = false;
  private readonly brought = signal<Brought[]>([]);

  private readonly file = new SavedDocument({
    documents: this.bridge.documents, name: 'chats', wait: 400, fits: areChats, value: () => savedChats(this.chats(), this.busy()),
    words: {
      unread: 'Saved chats could not be read or moved aside, so this session\'s chats will not be saved.',
      misshapen: 'Saved chats could not be read. They will be kept under another name, and a new list was started.',
      aside: name => `Saved chats could not be read. They were kept as ${name}, and a new list was started.`,
      unsaved: 'Chats were not saved',
    },
  });

  /** What the open chat is about. One without messages goes along with the Arena. */
  readonly scenario = computed(() => {
    const now = this.current();
    if (!now) return null;
    return now.messages.length ? now.scenario ?? null : this.isFree() ? null : this.injector.get(SWAN_ARENA).front().tag();
  });
  /** The model the open chat asks. */
  readonly picked = computed(() => { const now = this.current(); return now ? this.choiceFor(now) : null; });
  readonly canSend = computed(() => this.busy() === null && this.picked() !== null && (this.pictures().length > 0 || this.draft().trim() !== ''));

  // ── TextScreen ──

  /** The scenario and the last result go along anyway, so nothing is put in the message box unasked. */
  readonly pullsByItself = false;
  readonly currentText = null;
  readonly isUntouched = computed(() => this.draft() === '' || this.draft() === this.pulled());

  constructor() {
    void this.file.start(saved => this.opened(saved));
    queueMicrotask(() => this.injector.get(SWAN_DESK).onSave(() => {
      // Half an answer has not been marked as a change yet.
      if (this.busy() !== null) this.file.saveSoon();
      return this.file.save();
    }));
  }

  private opened(saved: Conversation[]): void {
    const begun = this.chats().filter(chat => chat.messages.length || this.held().has(chat.id) || chat.model);
    const ids = new Set(begun.map(chat => chat.id)), all = [...begun, ...saved.filter(chat => !ids.has(chat.id))];
    this.chats.set(all.length ? all : [newConversation()]);
    if (!this.find(this.selection())) this.selection.set((this.listed()[0] ?? this.chats()[0]).id);
  }

  find(id: string): Conversation | null { return this.chats().find(chat => chat.id === id) ?? null; }

  /** Who a chat asks first. */
  choiceFor(chat: Conversation): ModelChoice | null {
    const models = this.injector.get(ModelsStore);
    return chat.model ?? models.main() ?? models.fallback() ?? models.suggested();
  }

  // ── The message box ──

  write(text: string): void {
    this.draftText.set(text);
    if (text) return;
    this.pulled.set('');
    this.hasBrought = false;
  }
  addToDraft(text: string): void { this.write(this.draft() ? `${this.draft()}\n\n${text}` : text); }

  /** It waits in the message box to be looked over; nothing is sent until Send. */
  takeText(text: string): void {
    this.addToDraft(text);
    this.hasBrought = true;
  }

  /** The whole attempt, as plain text. One that is still untouched is replaced. */
  takePast(past: PastInHand): void {
    const story = storyOf(past.summary, past.detail);
    if (this.isUntouched()) { this.write(story); this.pulled.set(story); } else this.addToDraft(story);
    this.hasBrought = true;
  }

  async attach(files: File[]): Promise<void> {
    this.asking.set(null);
    const found: NewPicture[] = [], room = MOST_PICTURES - this.pictures().length;
    try { for (const file of files.slice(0, Math.max(room, 0))) found.push(await newPicture(file)); }
    catch (error) { this.asking.set(error instanceof Error ? error.message : 'That picture could not be read.'); return; }
    // Others may have come in while these were read.
    this.pictures.update(all => [...all, ...found].slice(0, MOST_PICTURES));
    if (files.length > room) this.asking.set(`Only ${MOST_PICTURES} pictures fit in one message.`);
  }
  detach(id: string): void { this.pictures.update(all => all.filter(one => one.id !== id)); }

  // ── Chats ──

  /** Uses an empty chat that is there already. With a main model it starts with that; without one it keeps the model you were using. */
  newChat(): void {
    this.isFree.set(false);
    const model = this.injector.get(ModelsStore).main() ? undefined : this.current()?.model, empty = this.listed().find(chat => !chat.messages.length);
    const chat = empty ?? newConversation();
    if (!empty) this.chats.update(all => [chat, ...all]);
    this.selection.set(chat.id);
    this.edit(chat.id, ({ model: _, ...rest }) => (model ? { ...rest, model } : rest));
  }

  chooseModel(model: ModelChoice): void { this.edit(this.selection(), chat => ({ ...chat, model })); }

  /** Says which scenario the open chat is about. */
  tie(scenario: ScenarioTag): void {
    this.edit(this.selection(), chat => ({ ...chat, scenario }));
    this.file.saveSoon();
  }

  /** Shows Chat with it. The page goes along when it has that challenge open. */
  open(id: string): void {
    this.injector.get(SWAN_DESK).show('chat');
    this.file.whenRead(() => {
      if (!this.find(id)) return;
      this.selection.set(id);
      this.injector.get(ChatArenaStore).follow(this.find(id)?.scenario ?? null);
    });
  }

  delete(id: string): void {
    if (this.busy() === id) this.stop(id);
    const files = (this.find(id)?.messages ?? []).flatMap(message => message.pictures ?? []).map(picture => picture.file);
    this.chats.update(all => all.filter(chat => chat.id !== id));
    if (!this.listed().length) this.chats.update(all => [...all, newConversation()]);
    if (this.selection() === id) this.selection.set(this.listed()[0].id);
    this.file.saveSoon();
    if (files.length) void this.bridge.pictures.remove({ files }).then(answer => { if ('problem' in answer) this.asking.set(answer.problem); });
  }

  /** The newest chat of this scenario, or one that begins with the first question asked in it. */
  chatFor(tag: ScenarioTag): string {
    return this.chats().find(chat => isSameScenario(chat.scenario, tag))?.id ?? this.begin(this.codeOf(tag), tag);
  }

  /** Starts a chat with the main model for another screen to hold. The open one stays open. */
  begin(title: string, scenario: ScenarioTag): string {
    const chat = newConversation({ title, scenario }), model = this.choiceFor(chat);
    this.held.update(all => new Set(all).add(chat.id));
    this.chats.update(all => [model ? { ...chat, model } : chat, ...all]);
    return chat.id;
  }

  private codeOf(tag: ScenarioTag): string {
    const challenge = this.injector.get(SWAN_ARENA).tabs().map(tab => tab.challenge()).find(one => one?.slug === tag.challenge);
    const scenario = challenge?.scenarios.find(one => one.id === tag.id);
    return scenario ? scenarioCode(scenario) : tag.name;
  }

  /** The box an answer goes back to: the one the text of its own question came from. */
  originAt(chat: string, index: number): Origin | null {
    return this.brought().filter(one => one.chat === chat && one.from <= index).at(-1)?.origin ?? null;
  }

  // ── Asking ──

  /** Sends what is in the message box. `origin` is where its text came from, if it was brought in. */
  async send(origin: Origin | null, seen: ChatAttachment[], scenario: ScenarioTag | null): Promise<void> {
    const chat = this.current();
    if (!this.canSend() || !chat) return;
    const text = this.draft(), waiting = this.pictures();
    if (waiting.length && this.onlyClaudeAnswers(chat)) { this.asking.set(ONLY_TEXT); return; }
    const pictures = await this.keepPictures(waiting);
    if (!pictures) return;
    if (this.busy() !== null) { this.asking.set(ANOTHER); this.forget(pictures); return; }
    if (!chat.messages.length && scenario) this.edit(chat.id, now => ({ ...now, scenario }));
    if (this.hasBrought) this.brought.update(all => [...all, { chat: chat.id, from: chat.messages.length, origin }]);
    this.write('');
    this.pictures.set([]);
    this.start(chat.id, { text, seen, pictures });
  }

  private onlyClaudeAnswers(chat: Conversation): boolean {
    return [this.choiceFor(chat), this.injector.get(ModelsStore).fallback()].every(model => !model || model.route.kind === 'claude');
  }

  /** Null when one could not be written. Then none is kept, and the message box stays as it is. */
  private async keepPictures(waiting: NewPicture[]): Promise<ChatPicture[] | null> {
    const files: ChatPicture[] = [];
    for (const { bytes, type, name } of waiting) {
      const answer = await this.bridge.pictures.save({ bytes, type });
      if ('problem' in answer) {
        this.asking.set(`The pictures could not be saved: ${answer.problem}`);
        this.forget(files);
        return null;
      }
      files.push({ file: answer.file, name });
    }
    return files;
  }
  private forget(pictures: ChatPicture[]): void { if (pictures.length) void this.bridge.pictures.remove({ files: pictures.map(one => one.file) }); }

  ask(chat: string, question: string, seen: ChatAttachment[]): Answer<Done> {
    const there = this.find(chat);
    if (!there) return { problem: 'That chat was deleted.' };
    if (this.busy() !== null) return { problem: ANOTHER, code: 'busy' };
    if (!this.choiceFor(there)) return { problem: NOBODY };
    this.start(chat, { text: question, seen, pictures: [] });
    return { done: true };
  }

  private start(id: string, { text, seen, pictures }: Question): void {
    const chat = this.find(id), model = chat && this.choiceFor(chat);
    if (!model || this.busy() !== null) return;
    this.asking.set(null);
    this.busy.set(id);
    this.began.set(Date.now());
    const question: ChatMessage = { id: crypto.randomUUID(), role: 'user', text, reasoning: '', ...(seen.length ? { seen } : {}), ...(pictures.length ? { pictures } : {}) };
    const messages = [...chat.messages, question], reply: ChatMessage = { id: crypto.randomUUID(), role: 'assistant', text: '', reasoning: '' };
    const title = !chat.messages.length && chat.title === NEW_TITLE ? titleFor(text, pictures) : chat.title;
    // The one asked last is first in the list.
    this.chats.update(all => [{ ...chat, model, title, messages: [...messages, reply] }, ...all.filter(one => one.id !== id)]);
    this.file.saveSoon();
    this.handle = this.injector.get(ModelsStore).ask({ messages, first: model, onPart: part => this.take(part, id, reply.id) });
  }

  /** The drawer needs this store, so it is fetched only here. */
  unasked(tab: SwanTabId): boolean { return !!this.injector.get(DrawerStore).of({ id: tab }).message.trim(); }

  /** The end of the answer does the rest, and only then is the chat free again. */
  stop(chat: string): void { if (this.busy() === chat) this.handle?.stop(); }

  private take(part: AnswerPart, id: string, reply: string): void {
    const change = (more: (message: ChatMessage) => Partial<ChatMessage>) => this.edit(id, chat => ({ ...chat, messages: chat.messages.map(message => message.id === reply ? { ...message, ...more(message) } : message) }));
    if (part.type !== 'speed') this.loading.set(part.type === 'loading' ? part.model : null);
    switch (part.type) {
      case 'speaker': change(() => ({ speaker: part.model.name, ...(part.byFallback ? { byFallback: true, passedOver: part.passedOver } : {}) })); break;
      case 'text': change(message => ({ text: message.text + part.text })); break;
      case 'thinking': change(message => ({ reasoning: message.reasoning + part.text })); break;
      case 'speed': change(() => ({ speed: part.tokensPerSecond })); break;
      case 'end': this.finish(part, id, reply, change); break;
    }
  }

  private finish(end: Extract<AnswerPart, { type: 'end' }>, id: string, reply: string, change: (more: () => Partial<ChatMessage>) => void): void {
    const answer = this.find(id)?.messages.find(message => message.id === reply), isWhole = end.outcome === 'complete';
    if (!isWhole) {
      const reason = end.outcome === 'stopped' ? STOPPED : end.problem ?? 'No answer came.';
      // Half an answer is marked, so it never passes for a whole one later. One without a word goes away.
      if (answer?.text || answer?.reasoning) change(() => ({ problem: reason }));
      else {
        this.edit(id, chat => ({ ...chat, messages: chat.messages.filter(message => message.id !== reply) }));
        if (end.outcome === 'failed') this.asking.set(reason);
      }
    }
    this.busy.set(null);
    this.handle = null;
    this.file.saveSoon();
    if (isWhole && answer?.text) void this.injector.get(ChatArenaStore).fillFrom(answer, id);
  }

  private edit(id: string, change: (chat: Conversation) => Conversation): void {
    this.chats.update(all => all.map(chat => (chat.id === id ? change(chat) : chat)));
  }
}
