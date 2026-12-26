/*
 * Author: Claude Opus 5.6
 * Date: 26-Dec-2026
 * PURPOSE: What the Tone screen chooses: how strong each human habit is, how fancy the emojis are, the language and the
 *          roll number, and the ready-made people. Turns that into a chain of engine transforms. Ported from Swan Singer.
 * SRP/DRY check: Pass - choosing only; every habit is a transform in the DASH engine.
 */
import { ChainStep } from './dash-engine';

export type HabitId = 'typos' | 'filler' | 'pauses' | 'quirks' | 'lazy' | 'emojis' | 'swearing' | 'lineBreaks' | 'backticks';
export interface Habit { id: HabitId; name: string; about: string; transform: string; }

/** In the order they stand on the screen. */
export const HABITS: Habit[] = [
  { id: 'typos', name: 'Typos', about: 'Wrong keys, swapped, dropped and doubled letters', transform: 'typos' },
  { id: 'filler', name: 'Filler words', about: '“like”, “I mean”, “you know”, “honestly”', transform: 'fillerwords' },
  { id: 'pauses', name: 'Pauses', about: '“um”, trailing dots, a dash where the thought breaks', transform: 'pauses' },
  { id: 'quirks', name: 'Word quirks', about: 'One person’s pet words, used every time. Another roll has other ones.', transform: 'wordquirks' },
  { id: 'lazy', name: 'Lazy typing', about: 'No capitals, no apostrophes, “u” and “rn”, sentences run together', transform: 'lazytyping' },
  { id: 'emojis', name: 'Emojis', about: 'At the end of a thought, sometimes doubled', transform: 'emoji-sprinkle' },
  { id: 'swearing', name: 'Swearing', about: 'English sentences only', transform: 'expletives' },
  { id: 'lineBreaks', name: 'Line-break marks', about: 'A written-out \\n where a line breaks, as in text copied from a log', transform: 'linebreakmarks' },
  { id: 'backticks', name: 'Backticks', about: 'Single words in `backticks`, terms first', transform: 'backticks' },
];

/** Typos come late, so added words get them too, and after backticks, whose insides they skip. Emojis and marks come
 *  last, so nothing damages them. */
const RUNNING_ORDER: HabitId[] = ['quirks', 'filler', 'pauses', 'lazy', 'swearing', 'backticks', 'typos', 'emojis', 'lineBreaks'];

export type Strengths = Partial<Record<HabitId, number>>;
export interface Tone { strengths: Strengths; fancy: number; language: string; roll: number; }
export interface NamedTone { name: string; strengths: Strengths; fancy: number; }

export const LANGUAGES = [
  { value: 'auto', label: 'Find the language' }, { value: 'en', label: 'English' }, { value: 'ru', label: 'Russian' },
  { value: 'vi', label: 'Vietnamese' }, { value: 'hi', label: 'Hindi' }, { value: 'ja', label: 'Japanese' }, { value: 'zh', label: 'Chinese' },
  { value: 'es', label: 'Spanish' }, { value: 'ko', label: 'Korean' }, { value: 'ar', label: 'Arabic' }, { value: 'de', label: 'German' },
];

export const PEOPLE: NamedTone[] = [
  { name: 'Tired office worker', strengths: { typos: 15, filler: 20, pauses: 40, quirks: 30, lazy: 20, emojis: 5 }, fancy: 10 },
  { name: 'Teenager texting', strengths: { typos: 20, filler: 40, quirks: 60, lazy: 90, emojis: 25, swearing: 5 }, fancy: 50 },
  { name: 'Voice-to-text', strengths: { filler: 55, pauses: 55, quirks: 40 }, fancy: 0 },
  { name: 'Angry customer', strengths: { typos: 30, filler: 15, pauses: 15, quirks: 20, lazy: 35, emojis: 5, swearing: 12 }, fancy: 0 },
];

export const START: Tone = { strengths: PEOPLE[0].strengths, fancy: PEOPLE[0].fancy, language: 'auto', roll: 0 };

/** The habits as a chain. The roll is always written, also 0: it tells the typos to spare code and links. */
export function toneSteps(tone: Tone): ChainStep[] {
  return RUNNING_ORDER.filter(id => (tone.strengths[id] ?? 0) > 0).map(id => ({
    id: HABITS.find(habit => habit.id === id)!.transform,
    param: `${tone.strengths[id]} roll=${tone.roll} lang=${tone.language}${id === 'emojis' ? ` fancy=${tone.fancy}` : ''}`,
  }));
}

/** The same person: the same habits. The roll and the language belong to the text at hand. */
export function soundsLike(tone: Pick<Tone, 'strengths' | 'fancy'>, person: NamedTone): boolean {
  return tone.fancy === person.fancy && HABITS.every(habit => (tone.strengths[habit.id] ?? 0) === (person.strengths[habit.id] ?? 0));
}
