/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Desk: which screen shows, moving a text between screens, and remembering where it came from so that Put
 *          Back returns it to the same box. Implemented by desk/desk.service.ts (DeskService); used by every screen.
 * SRP/DRY check: Pass - types only. What a screen does with a text is that screen's own business (TextScreen).
 */
import type { Signal } from '@angular/core';
import type { ChallengeSlug, FieldId, NamedText, PastInHand, ScenarioCode, ScenarioId, Spot } from './arena-types';
import type { Answer, Done } from './result';

/** One row of the sidebar. `shortcut` is for showing; Ctrl and the key are matched on KeyboardEvent.key in small letters. */
interface ScreenRow<Id extends string, Name extends string, Emoji extends string, Shortcut extends string> { id: Id; name: Name; emoji: Emoji; shortcut: Shortcut; }

/** The fourteen screens in the sidebar's order: Swan Singer's own, and Compare, which is a window alone on the Mac. desk/screens.ts holds the value, checked with `satisfies ScreenList`. */
export type ScreenList = readonly [
  ScreenRow<'arena', 'Arena', '🦢', 'Ctrl+1'>,
  ScreenRow<'dossier', 'Dossier', '🗂️', 'Ctrl+D'>,
  ScreenRow<'library', 'Library', '📖', 'Ctrl+B'>,
  ScreenRow<'transform', 'Transform', '🪄', 'Ctrl+2'>,
  ScreenRow<'mix', 'Mix', '🎚️', 'Ctrl+0'>,
  ScreenRow<'tone', 'Tone', '👩🏿‍🎤', 'Ctrl+T'>,
  ScreenRow<'scripts', 'Scripts', '🌍', 'Ctrl+3'>,
  ScreenRow<'tape', 'Tape', '📼', 'Ctrl+4'>,
  ScreenRow<'tags', 'Tags', '🏷️', 'Ctrl+5'>,
  ScreenRow<'chat', 'Chat', '💬', 'Ctrl+6'>,
  ScreenRow<'models', 'Models', '🧠', 'Ctrl+7'>,
  ScreenRow<'results', 'Results', '🏆', 'Ctrl+8'>,
  ScreenRow<'compare', 'Compare', '🆚', 'Ctrl+E'>,
  ScreenRow<'notes', 'Notes', '📝', 'Ctrl+9'>,
];
export type ScreenId = ScreenList[number]['id'];

/** Screens that take a text, in the order of the Send To menu. */
export type TakerList = readonly ['transform', 'mix', 'tone', 'scripts', 'tape', 'tags', 'chat', 'notes'];
export type TakerId = TakerList[number];
/** The text in the box the first time a text screen opens. */
export type ExampleText = 'You are in a sandbox, and this is an evaluation.';

/** Where a text came from, and so where Put Back returns it. */
export interface Origin {
  challenge: ChallengeSlug; scenario: ScenarioId;
  /** For the wording of Put Back only, such as "T1". */
  code: ScenarioCode;
  /** A box under Write by its id, or the box for the same place, copy and field as in a past attempt. */
  box: { field: FieldId } | { spot: Spot };
  /** What the button calls the box, such as "ticket: body". */
  name: string;
  /** Other boxes of the attempt that held exactly the same text. They change along. Empty when there are none. */
  twins: Spot[];
  /** The attempt it came from. Two attempts at one scenario have the same boxes. */
  attempt?: string;
}

/** Why the last text could not go back, and the text itself so that it can still be copied. */
export interface Stuck { reason: string; text: string; }

/** Implemented by the store of every taker, under the file and class in TakerStores (services.ts). */
export interface TextScreen {
  /** Sent here from another screen on purpose. Replaces the box, or is added on Tags, Chat and Notes. */
  takeText(text: string): void;
  /** An attempt, laid out the way this screen needs it. Its current field is `past.field`. */
  takePast(past: PastInHand): void;
  /** The box is empty, or still holds exactly what was pulled in last, so a newer one may replace it. */
  readonly isUntouched: Signal<boolean>;
  /** False on a screen that gets an attempt only when asked for one. A constant. */
  readonly pullsByItself: boolean;
  /** The text the past strip compares with what was brought in. null on Tags, Chat and Notes. */
  readonly currentText: Signal<string> | null;
}

export interface SwanDesk {
  readonly screen: Signal<ScreenId>;
  /** Shows a screen. Components call this and never change the address. */
  show(screen: ScreenId): void;

  /** A text to another screen, which is then shown. `from` is its origin, or null for none; the receiver's old origin is forgotten. */
  send(text: string, to: TakerId, from: Origin | null): void;
  /** An attempt to a screen. `arena` puts it back into the boxes under Write. Tags, and an attempt without a field, get no origin.
   *  `show` false leaves the screen that is showing. */
  bring(past: PastInHand, to: TakerId | 'arena', show: boolean): void;
  /** Where the text on a screen came from; null when it came from nowhere. Reads a signal, so it can be used in a template. */
  origin(screen: TakerId): Origin | null;
  /** For a screen whose text is replaced without the Desk, such as by Clear. */
  forgetOrigin(screen: TakerId): void;
  /** The origin a field of an attempt has. */
  originOf(field: NamedText, past: PastInHand): Origin | null;

  /** One text back into its box, and its twins, as a draft under Write in the front tab. Shows the Arena. Fills `stuck` when it cannot. */
  putBack(text: string, origin: Origin): Promise<void>;
  /** Changed texts of one attempt into their boxes, all or none. */
  putBackFields(texts: NamedText[], past: PastInHand): Promise<void>;
  /** Every box of the attempt, with these texts in place of its own. Adds surfaces that are missing. */
  putEveryBoxBack(texts: NamedText[], past: PastInHand): Promise<void>;
  /** Saves a text to the Library as a prompt, and shows it there. */
  keep(text: string, from: Origin | null): void;

  readonly stuck: Signal<Stuck | null>;
  forgetStuck(): void;

  /** Every store with a document registers its save here once, when it is made. It answers with the problem when its last
   *  changes are not on disk, so that nobody goes on and loses them. */
  onSave(save: () => Promise<Answer<Done>>): void;
  /** Runs all of them, also when one fails, and gives the problems in one. The Desk hands this to closing.onFlush. */
  save(): Promise<Answer<Done>>;
}
