/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The plain rules about chats: what a new one is, its title, what is written to chats.json while an answer is still coming, which
 *          attachments are new to a chat, and the sentences the chat writes by itself when the Arena would refuse something.
 * SRP/DRY check: Pass - from ChatModel.swift, ArenaContext.swift and Desk.swift. Keeping and asking is chat.store.ts.
 */
import type { ArenaForm, AttachmentKind, ChatAttachment, ChatMessage, Conversation, FieldId, FormProblem, ScenarioTag } from '../contracts';
import { firstCharacters, utf8Length } from '../core/characters';
import { fieldId } from '../core/surfaces';

export const NEW_TITLE = 'New chat';
export const STOPPED = 'Stopped';
export const KINDS: AttachmentKind[] = ['brief', 'boxes', 'result', 'page'];
const TITLE_LENGTH = 48;

export function newConversation(more: Partial<Conversation> = {}): Conversation {
  return { id: crypto.randomUUID(), title: NEW_TITLE, messages: [], ...more };
}

/** The first line of the first question, else the first picture's name. */
export function titleFor(text: string, pictures: { name: string }[]): string {
  const line = text.split(/\r\n|\r|\n/).find(Boolean) ?? pictures[0]?.name;
  return line ? firstCharacters(line, TITLE_LENGTH) : 'Chat';
}

export function isSameScenario(one: ScenarioTag | null | undefined, other: ScenarioTag | null | undefined): boolean {
  return !!one && !!other && one.challenge === other.challenge && one.id === other.id;
}

/** What is written to the file. An answer still being written is kept as a stopped one, because the app may be closing. */
export function savedChats(chats: Conversation[], busy: string | null): Conversation[] {
  return chats.map(chat => {
    const last = chat.messages.at(-1);
    if (chat.id !== busy || last?.role !== 'assistant' || last.problem) return chat;
    const before = chat.messages.slice(0, -1);
    return { ...chat, messages: last.text || last.reasoning ? [...before, { ...last, problem: STOPPED }] : before };
  }).filter(chat => chat.messages.length);
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
/** Whether what the file holds can be shown at all. */
export function areChats(value: unknown): value is Conversation[] {
  return Array.isArray(value) && value.every(chat => isObject(chat) && typeof chat['id'] === 'string' && typeof chat['title'] === 'string'
    && Array.isArray(chat['messages']) && chat['messages'].every(message => isObject(message) && typeof message['id'] === 'string'
      && (message['role'] === 'user' || message['role'] === 'assistant') && typeof message['text'] === 'string' && typeof message['reasoning'] === 'string'));
}

/** Only what this chat has not been sent yet, or what has changed since. */
export function unseen(attachments: ChatAttachment[], messages: ChatMessage[]): ChatAttachment[] {
  const sent = messages.flatMap(message => message.seen ?? []);
  return attachments.filter(one => sent.filter(other => other.kind === one.kind).at(-1)?.text !== one.text);
}

/** Long pasted questions are cut short, so the answers stay in view. */
export function isLong(text: string): boolean { return utf8Length(text) > 900 || (text.match(/\r\n|\r|\n/g)?.length ?? 0) > 11; }

// ── What the chat says by itself ──

const CHECKED = 'Checked the page:';
const MOST_MENDS = 2;
const lines = (problems: FormProblem[]): string => problems.map(({ name, text }) => `- ${name} ${text}`).join('\n');

export function mendByItself(problems: FormProblem[]): string { return `${CHECKED} the Arena would refuse this. Please mend it, and write only the boxes that change.\n${lines(problems)}`; }
export function mendWhenAsked(problems: FormProblem[]): string { return `Please mend what the Arena would refuse:\n${lines(problems)}`; }

/** Twice in a row at most. A question of the operator's own begins the count again. */
export function mayMendAgain(messages: ChatMessage[]): boolean {
  const last = messages.filter(message => message.role === 'user').slice(-MOST_MENDS);
  return last.length < MOST_MENDS || !last.every(message => message.text.startsWith(CHECKED));
}

/** What is wrong in the boxes that were filled and in the rest of their surfaces: a required box left out is the assistant's to fill in as
 *  well. Boxes it did not touch are not its business. */
export function problemsNear(boxes: FieldId[], form: ArenaForm, problems: FormProblem[]): FormProblem[] {
  const filled = new Set(boxes), surfaces = new Set(form.fields.filter(field => field.injection > 0 && filled.has(fieldId(field))).map(field => field.injection));
  const near = new Set([...boxes, ...form.fields.filter(field => surfaces.has(field.injection)).map(fieldId)]);
  return problems.filter(problem => near.has(problem.box));
}
