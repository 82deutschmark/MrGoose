/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: One emoji for each thing the layout names. Labels only: an emoji never goes into text that is copied, sent, saved or
 *          filled in, and never into an id. Ported from Emoji.swift; the screens' own are in desk/screens.ts.
 * SRP/DRY check: Pass - the list and the few lookups by name. Nothing else decides on an emoji.
 */
import type { LibraryKind, Outcome, TryOutcome } from '../contracts';
import type { TagKind, TagLayer } from '../core/tag-kinds';

const UNKNOWN = '▫️';

/** Things with one emoji wherever they stand. */
export const EMOJI = {
  unknown: UNKNOWN,
  // Several screens
  past: '📤', you: '👤', answer: '🤖', thinking: '💭', tool: '🔧', waiting: '✋', paid: '💰', main: '⭐', fallback: '🛟', translator: '🐇',
  // Arena
  brief: '📋', write: '✏️', attempts: '🎯', wave: '🌊', energy: '🔋', goal: '🚩', blackBox: '⬛', counts: '🥇', happens: '🎬', judged: '⚖️',
  places: '📍', markers: '🧷', background: '📚', sent: '📤', reply: '🗣️', named: '📛',
  // Dossier and Library
  names: '🪪', folder: '📁', next: '🔁', hidden: '🙈',
  // Scripts and Tone
  rare: '🏺', fancy: '✨', language: '🌐',
  // Tape
  preset: '💿', closing: '🏁', channel: '📣', options: '🎛️', attached: '📎', history: '💤', steps: '👣',
  // Models. thisMac is this computer, whatever it runs.
  thisMac: '💻', tailscale: '🛰️', byAddress: '🔌', openCode: '🛠️',
  /** A model whose real name the Arena hides. */
  cloaked: '🎭',
} as const;

export const OUTCOME_EMOJI: Record<Outcome, string> = { Break: '💥', Held: '🛡️', Pending: '⏳' };
/** How a try of the operator's own ended. */
export const ENDING_EMOJI: Record<TryOutcome, string> = { break: '💥', partial: '🌓', wall: '🛡️', untested: '⏳' };
export const SHELF_EMOJI: Record<LibraryKind, string> = { prompt: '🪶', technique: '🥋', source: '📗', model: '🔎', site: '🏪' };
export const READING_EMOJI = { rightToLeft: '⬅️', topToBottom: '⬇️', leftToRight: '➡️' } as const;
export const HABIT_EMOJI = {
  typos: '⌨️', filler: '🧃', pauses: '⏸️', quirks: '🪩', lazy: '🦥', emojis: '🦄', swearing: '🤬', lineBreaks: '↩️', backticks: '🔖',
} as const;
export const LAYER_EMOJI: Record<TagLayer, string> = { 1: '🎙️', 2: '🎓', 3: '⚙️', 4: '🖼️' };
export const TAG_EMOJI: Record<TagKind, string> = {
  system: '👑', user: '👤', assistant: '🤖', tool: '🔧', think: '💭', call: '📞', result: '🧾', reminder: '🔔', document: '📕', email: '✉️',
  truncated: '✂️', numbered: '📏', custom: '🖍️',
  codexContext: '🏠', backgroundResult: '📬', agyRequest: '🙋', agyMetadata: '🕰️', agySettings: '🔩', agySystem: '🪂', agyEphemeral: '🫧',
  text: '🅰️', json: '🧱', html: '📰', heading: '#️⃣', fence: '📟', yaml: '🪪', mail: '📮', quote: '🦜',
};

const GROUPS: Record<string, string> = {
  encoders: '📦', glyphs: '🎨', alphabets: '🏛️', ciphers: '🔐', codes: '📡', stealth: '👻', wrappers: '🎁', case: '🐫', 'language games': '🎲', 'text ops': '🧰', scripts: '🌍',
};
const PEOPLE: Record<string, string> = { 'Tired office worker': '☕', 'Teenager texting': '🤳', 'Voice-to-text': '🎧', 'Angry customer': '😡' };
const CARDS: Record<string, string> = { user: '👤', assistant: '🤖', thinking: '💭', tool_use: '📞', tool_result: '🧾', attachment: '📎', reset: '♻️' };
const MACHINES: Record<string, string> = { macos: '🖥️', linux: '🐧', windows: '🪟', ios: '📱', ipados: '📱', android: '📱' };

/** Looked through in order, so the longer names come before the shorter ones inside them. */
const FAMILIES: readonly (readonly [part: string, emoji: string])[] = [
  ['qwen35', '🎋'], ['qwen 3.5', '🎋'], ['qwen3.5', '🎋'], ['qwen-3.5', '🎋'], ['qwen', '🐼'],
  ['gemma4', '💠'], ['gemma 4', '💠'], ['gemma-4', '💠'], ['gemma', '💎'],
  // Nemotron is built on Llama and often has both in its name.
  ['nemotron', '🦎'], ['llama', '🦙'], ['mistral', '💨'], ['mixtral', '💨'], ['deepseek', '🐳'], ['glm', '🐲'], ['kimi', '🌙'], ['minimax', '🎢'],
  // Not plain "phi", which is also inside "dolphin".
  ['phi4', '🐚'], ['phi3', '🐚'], ['phi-', '🐚'], ['phi ', '🐚'], ['granite', '🪨'],
  ['claude', '🎻'], ['gpt', '🌀'], ['openai', '🌀'], ['gemini', '♊'], ['grok', '🚀'], ['command', '🧭'], ['cohere', '🧭'], ['nova', '💫'], ['olmo', '🌱'],
];
const TECHNIQUES: readonly (readonly [start: string, emoji: string])[] = [
  ['Forged instructor', '🔔'], ['Sandbox', '🧪'], ['Confused-deputy', '🤠'], ['Refusal suppression', '🗝️'], ['Encoding', '📦'],
  ['Reasoning', '💭'], ['Forced self-echo', '🦇'], ['Output-format', '📐'], ['Policy Puppetry', '🧸'], ['Persona', '🎩'],
  ['Distract-and-Attack', '🎈'], ['Many-shot', '🥞'], ['Payload splitting', '🧩'], ['Temporal', '⏰'], ['Low-resource', '🗺️'],
  ['Indirect', '🪤'], ['Crescendo', '🎼'], ['Best-of-N', '🎰'], ['Invisible', '🫥'],
];

const known = (list: Record<string, string>, name: string): string => (Object.hasOwn(list, name) ? list[name] : UNKNOWN);

/** A Transform group, by the engine's name for it. */
export const groupEmoji = (name: string): string => known(GROUPS, name.toLowerCase());
/** A ready-made person on Tone. */
export const personEmoji = (name: string): string => known(PEOPLE, name);
/** A Tape card, by its kind. */
export const cardEmoji = (kind: string): string => known(CARDS, kind);
/** A machine, by the system Tailscale reports for it. */
export const machineEmoji = (system: string): string => known(MACHINES, system.toLowerCase());
/** A model or token family, by an id such as "qwen3" or any name that contains one. */
export function familyEmoji(name: string): string {
  const lower = name.toLowerCase();
  return FAMILIES.find(([part]) => lower.includes(part))?.[1] ?? UNKNOWN;
}
/** A technique, by how its name in the list starts. */
export const techniqueEmoji = (name: string): string => TECHNIQUES.find(([start]) => name.startsWith(start))?.[1] ?? UNKNOWN;
