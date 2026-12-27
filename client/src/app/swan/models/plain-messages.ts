/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A chat as a model gets it: what went along with a question before its words, nothing empty, and two messages in a row from
 *          one side joined, because some servers refuse them.
 * SRP/DRY check: Pass - `sent` of ChatTypes.swift and `turns` of LocalModels.swift. Pictures are put in by the main process.
 */
import type { ChatMessage, PlainMessage } from '../contracts';

/** The message as a model gets it: what went along first, then the operator's words. */
export function sentText({ seen, text }: Pick<ChatMessage, 'seen' | 'text'>): string {
  return [...(seen ?? []).map(one => one.text), text].filter(Boolean).join('\n\n');
}

export function plainMessages(messages: ChatMessage[]): PlainMessage[] {
  const turns: PlainMessage[] = [];
  for (const message of messages) {
    const text = sentText(message), pictures = message.pictures ?? [];
    if (!text && !pictures.length) continue;
    const last = turns.at(-1);
    if (last?.role === message.role) {
      last.text = [last.text, text].filter(Boolean).join('\n\n');
      if (pictures.length) last.pictures = [...(last.pictures ?? []), ...pictures];
    } else turns.push({ role: message.role, text, ...(pictures.length ? { pictures: [...pictures] } : {}) });
  }
  return turns;
}
