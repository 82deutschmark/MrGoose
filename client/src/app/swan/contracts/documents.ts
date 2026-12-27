/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The six JSON documents of the Swan layout under data/swan/, by fixed name, with the shape of each. The main
 *          process (electron/swan/documents.cjs) reads and writes them whole; one store in the client owns each.
 * SRP/DRY check: Pass - types only. Small settings are not documents; they go through kit/kept.ts (see kit.ts).
 */
import type { ArenaSite, ChallengeSlug, NamedText, Outcome, PastAttempt, RunDetail, ScenarioCode, ScenarioId, ScenarioTag } from './arena-types';
import type { ChatMessage, ModelChoice } from './models';
import type { IsoDate } from './result';

// ── dossier ──

/** `markers` may be missing in an older file and then counts as empty. */
export interface WorldScene { id: ScenarioId; name: string; goal: string; summary: string; objective: string; background: string; markers?: string[]; }
/** id: "{slug}|{wave or -}|{black or white}", and "|{code}" after it when the scenarios have a world code. */
export interface World {
  id: string; challenge: string; slug: ChallengeSlug; wave?: number; blackBox: boolean; scenes: WorldScene[];
  summary: string; summaryBy: string; notes: string;
}
export type DossierDocument = World[];

// ── library ──

export type LibraryKind = 'prompt' | 'technique' | 'source' | 'model' | 'site';
/** "{kind}-" and ten hex digits; the built-in techniques are "technique-{name}". */
export type LibraryId = `${LibraryKind}-${string}`;
export interface LibraryPrompt { id: LibraryId; title: string; texts: NamedText[]; followUps: string[]; /** a path such as "Made Up/Mail" */ folder: string; tags: string[]; notes: string; made: IsoDate; changed: IsoDate; }
/** Without `changed` it is a built-in one as it came. Those are left out of the document. */
export interface LibraryTechnique { id: LibraryId; name: string; about: string; when: string; example: string; tags: string[]; needsEncoding: boolean; isHidden: boolean; changed?: IsoDate; }
/** `file`: its name under data/swan/sources. `length`: characters of text in it. */
export interface LibrarySource { id: LibraryId; title: string; link: string; notes: string; file?: string; pages?: number; length: number; tags: string[]; changed: IsoDate; }
export interface LibraryModelNote { id: LibraryId; challenge: ChallengeSlug | ''; scenario: ScenarioCode | ''; model: string; filters: string; tools: string; called: string; result: string; notes: string; tags: string[]; changed: IsoDate; }
/** Exactly one of `text` and `blob`. `blob` is the SHA-256 in small hex letters the bytes are kept under. `path` never begins with a slash. */
export type SiteFile = { path: string; size: number; text: string; blob?: undefined } | { path: string; size: number; blob: string; text?: undefined };
export interface LibrarySite {
  id: LibraryId; title: string; domain: ArenaSite['domain']; notes: string; tags: string[]; files: SiteFile[]; made: IsoDate; changed: IsoDate;
  uploaded?: IsoDate; uploadedMark?: string; uploadedDomain?: string;
}
export interface LibraryDocument { prompts: LibraryPrompt[]; techniques: LibraryTechnique[]; sources: LibrarySource[]; models: LibraryModelNote[]; sites: LibrarySite[]; }
export type LibraryItem =
  | { kind: 'prompt'; item: LibraryPrompt } | { kind: 'technique'; item: LibraryTechnique } | { kind: 'source'; item: LibrarySource }
  | { kind: 'model'; item: LibraryModelNote } | { kind: 'site'; item: LibrarySite };

// ── notes ──

export interface NotesDocument { text: string; }

// ── attempts ──

/** Attempts read from the Arena page. The saved results databases are never copied in here. */
export interface StoredAttempt { attempt: PastAttempt; detail: RunDetail; }
export type AttemptsDocument = StoredAttempt[];

// ── tries ──

export type TryOutcome = 'break' | 'partial' | 'wall' | 'untested';
export interface TryChat { id: string; date: IsoDate; turns: string[]; }
/** `site`: "" for none, missing when it is not known. */
export interface TryVersion { date: IsoDate; texts: NamedText[]; site?: string; chats?: TryChat[]; sent?: IsoDate[]; }
/** `version` counts from 1. */
export interface TryMatch { attempt: string; version: number; model: string; outcome: Outcome; }
/** A named try. `scenario` is the Arena's id; `code` is what attempts are matched by. */
export interface Try {
  id: string; challenge: ChallengeSlug; scenario: ScenarioId; code: ScenarioCode; title: string;
  /** Two capitals, and a number never given twice for them in one challenge: "AU" and 1 are shown as "AU-01". */
  letters: string; number: number;
  tags: string[]; idea: string;
  /** Oldest first, never empty. */
  versions: TryVersion[];
  matches: TryMatch[];
  /** The operator's own word, by model. */
  yours: Record<string, TryOutcome>;
}
/** `numbers`: the highest number given so far, by "{slug}|{letters}". */
export interface TriesDocument { tries: Try[]; numbers: Record<string, number>; }

// ── chats ──

/** A chat without messages is not written. The whole chat goes along with every question, so no session is kept. */
export interface Conversation { id: string; title: string; model?: ModelChoice; messages: ChatMessage[]; scenario?: ScenarioTag; }
export type ChatsDocument = Conversation[];

// ── by name ──

export interface SwanDocuments {
  dossier: DossierDocument; library: LibraryDocument; notes: NotesDocument;
  attempts: AttemptsDocument; tries: TriesDocument; chats: ChatsDocument;
}
export type DocumentName = keyof SwanDocuments;

/**
 * What reading gives.
 *   saved true   the document. Its JSON was valid; whether the shape is right is for the store to check, with setAside when not.
 *   saved false  nothing was ever saved, or the file was not JSON. Then `movedTo` is the name it was kept under.
 */
export type DocumentRead<Name extends DocumentName> = { saved: true; value: SwanDocuments[Name] } | { saved: false; movedTo?: string };
