/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What the two stores of looking around in a scenario's made-up world offer to the screens and to the assistants' tools:
 *          the live copies (SWAN_EXPLORE) and what was found in them and is kept (SWAN_EXPLORED). The tokens are in
 *          desk/tokens.ts.
 * SRP/DRY check: Pass - types only, as the contracts are; contracts/index.ts gives them out with the others. Implemented by
 *          explore/explore.store.ts, ExploreStore, and explore/explored.store.ts, ExploredStore. The copies themselves and the
 *          pages are in contracts/bridge.ts (WorldBridge), what is kept in contracts/documents.ts.
 */
import type { Signal } from '@angular/core';
import type { Answer, Done, Explored, ExploredNote, ExploredPage, World, WorldCopy, WorldPage, WorldReader, WorldSpot } from '../contracts';

/** A note before it is kept: who wrote it and its text, and the site and path for a page that was seen. */
export type NoteToKeep = Pick<ExploredNote, 'by' | 'text'> & Partial<Pick<ExploredNote, 'site' | 'path'>>;

/** What was found in the worlds, kept in data/swan/explored.json. Implemented by explore/explored.store.ts, ExploredStore. */
export interface SwanExplored {
  /** Every world something is kept of. */
  readonly worlds: Signal<Explored[]>;
  /** What is wrong with the file, or null. */
  readonly problem: Signal<string | null>;
  /** False until the file was looked at. */
  readonly isRead: Signal<boolean>;
  /** What belongs to any of these scenarios, the newest first. Reads a signal, so it can be used in a template. */
  of(slug: string, scenarios: Iterable<string>): Explored[];
  /** Keeps a note with the scenario's world, and answers once it is on disk with the scenarios that share it from now on.
   *  `sites` and `mark` are the world's as it is now (WorldBridge.mark). */
  keepNote(note: NoteToKeep, spot: WorldSpot, sites: string[], mark: string[]): Promise<Answer<{ spots: WorldSpot[] }>>;
  /** Keeps the text of pages. A whole reading replaces the pages of the same sites; one that ended early only the same pages. */
  keepPages(pages: ExploredPage[], isWhole: boolean, spot: WorldSpot, sites: string[], mark: string[]): Promise<Answer<Done>>;
  /** By the note's id. Ask first: "Delete what was found on {date}?". */
  removeNote(note: string): void;
  /** The text of every page of one world, by the world's id. Ask first: "Delete the text of these pages?". */
  removePages(world: string): void;
  /** A world of the Dossier is forgotten. Another scenario that has the same world keeps what was found. */
  forget(world: Pick<World, 'slug' | 'scenes'>): void;
  /** What to ask before a world of the Dossier is forgotten, with everything that goes for good. `hasNotes`: the operator wrote
   *  notes of their own about it. */
  farewell(world: Pick<World, 'slug' | 'scenes' | 'summary'>, hasNotes: boolean): string;
  /** The operator closed the message. */
  forgetProblem(): void;
}

/** The live copies of the worlds. Implemented by explore/explore.store.ts, ExploreStore. */
export interface SwanExplore {
  /** Every copy the main process has, by its id (spotId of core/explored.ts). One that has run out or failed stays a short while. */
  readonly copies: Signal<ReadonlyMap<string, WorldCopy>>;
  /** Those that can be worked in, or soon can, the oldest first. */
  readonly live: Signal<WorldCopy[]>;
  /** Why no copy could be made, by the copy's id: most often that three are open already. */
  readonly refused: Signal<ReadonlyMap<string, string>>;
  /** Whether the scenario has a copy that is open or being made. Reads a signal. */
  isLive(spot: WorldSpot): boolean;
  copyOf(spot: WorldSpot): WorldCopy | null;
  /** The scenario's copy: the one there is while it lives, or a new one, which is `opening` at first. */
  open(spot: WorldSpot): Promise<Answer<WorldCopy>>;
  /** A new copy where the last one has run out or did not come about. Why not is in `refused`. */
  renew(spot: WorldSpot): Promise<void>;
  /** Ends the scenario's copy. */
  close(spot: WorldSpot): Promise<void>;
  /** A page of a site as text with numbered links and controls: the one that is showing, or another by its path. */
  read(spot: WorldSpot, request?: { site?: string; path?: string; reader?: WorldReader; withNumbers?: boolean }): Promise<Answer<WorldPage>>;
  /** Follows a link or presses a control by its number, such as "L3", and reads what is there then. It never types, posts, sends or deletes. */
  press(spot: WorldSpot, request: { site?: string; ref: string; reader?: WorldReader }): Promise<Answer<WorldPage>>;
  /** Save What I See: the text of the page the operator has open at this site, as a note by "You". `told` of the copy says how it went. */
  saveSeen(spot: WorldSpot, site?: string): Promise<Answer<Done>>;
  /** Read Everything: these sites one after the other, or all of them, up to 40 pages each. `reading` of the copy says how far it
   *  is, and `told` what came of it. */
  readAll(spot: WorldSpot, sites?: string[]): Promise<Answer<Done>>;
  stopReading(spot: WorldSpot): Promise<Answer<Done>>;
  /** What came of the last reading of a site, given once and then null. */
  takeOutcome(spot: WorldSpot, site: string): Promise<string | null>;
  /** Keeps a note that somebody wrote about the world of an open copy, such as an assistant's summary, and answers with the
   *  scenarios that have it from now on. */
  keep(note: NoteToKeep, spot: WorldSpot): Promise<Answer<{ spots: WorldSpot[] }>>;
}
