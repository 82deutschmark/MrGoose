/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What the screens' stores offer to other screens, and the injection tokens they are reached through. A screen
 *          imports a token and its interface, never another screen's store.
 * SRP/DRY check: Pass - types only. What a store has for its own screen alone is not listed here.
 */
import type { Signal } from '@angular/core';
import type { SwanTabId } from './arena-calls';
import type { ArenaForm, ArenaSite, Challenge, ChallengeSlug, FieldId, Filling, Glance, NamedText, Outcome, PastAttempt, PastInHand, RawAttempt, RunDetail, RunSummary, Scenario, ScenarioCode, ScenarioId, ScenarioTag } from './arena-types';
import type { SwanBackend } from './backend';
import type { CompareContent, MrGooseSwanApi } from './bridge';
import type { Origin, SwanDesk, TakerId, TextScreen } from './desk';
import type { LibraryDocument, LibraryId, LibraryItem, LibraryKind, LibrarySite, Try, TryOutcome, World } from './documents';
import type { SwanEngine } from './engine';
import type { SwanDialogs } from './kit';
import type { AttachmentKind, ChatAttachment, SwanModels } from './models';
import type { Answer, Done } from './result';
import type { SwanAssistants } from '../assistant/contract';
import type { SwanExplore, SwanExplored } from '../explore/swan-explore';
import type { SwanSteps } from '../steps/swan-steps';

// ── Arena (group 4a) ──

export type ArenaPane = 'write' | 'brief' | 'attempts';

/** One Swan tab. Whoever starts work that takes a while keeps the tab it began in. */
export interface SwanArenaTab {
  readonly id: SwanTabId;
  readonly title: Signal<string>;
  /** null until the page's challenge was read. */
  readonly challenge: Signal<Challenge | null>;
  readonly scenario: Signal<Scenario | null>;
  readonly tag: Signal<ScenarioTag | null>;
  /** The form read last. It may be another scenario's: see `pageMatches`. */
  readonly form: Signal<ArenaForm | null>;
  readonly pageMatches: Signal<boolean>;
  readonly glance: Signal<Glance | null>;
  readonly models: Signal<string[]>;
  /** What the app holds for boxes and the page does not have yet. */
  readonly drafts: Signal<ReadonlyMap<FieldId, string>>;
  readonly pane: Signal<ArenaPane>;
  /** A job is under way. A second one is refused, not queued. */
  readonly busy: Signal<boolean>;
  readonly sending: Signal<boolean>;
  /** Attempts of the challenge read so far, newest first, shared by all tabs on it. */
  readonly attempts: Signal<PastAttempt[]>;
  /** The box used last, for Put in Box and the marker board. */
  readonly currentBox: Signal<FieldId | null>;
  /** "" for none. */
  readonly site: Signal<string>;
  /** The site a text used again went out with, while the form does not have it. "" for none. */
  readonly wantsSite: Signal<string>;
  readonly problem: Signal<string | null>;
  readonly note: Signal<string | null>;

  /** Looks at the page now: whether a run is going, its model, its site. A page that is busy or not open is passed over. */
  look(): Promise<void>;
  /** Reads the page's challenge again. */
  refresh(): void;
  /** To another challenge in this tab, or null for the Arena's front page. Asks first when something would be lost. */
  goTo(slug: ChallengeSlug | null): Promise<Answer<Done>>;
  /** Goes on, on the page, to the scenario that is picked here. */
  switchPage(): void;
  /** Sets the page up for these models. */
  setUpModels(names: string[]): void;
  /** The site is no longer waited for. */
  forgetSite(): void;

  showPane(pane: ArenaPane): void;
  /** Changes the scenario here and on the page. Fills in, sends and reads nothing. */
  pick(scenario: ScenarioId): Promise<void>;
  /** A draft if there is one, else what the page has. */
  textOf(box: FieldId): string;
  nameOf(box: FieldId): string;
  /** A site for the page's form by its domain, or null for none. Whoever asks shows the problem. */
  useSite(site: string | null): Promise<Answer<Done>>;
  /** Drafts only, for a text that was not typed. What the operator had typed there stays in reach. Never touches the page. */
  setDraft(box: FieldId, text: string): void;
  /** Goes to a box under Write and lights it. */
  jumpTo(box: FieldId): void;
  detailOf(attempt: string): RunDetail | null;
  /** Reads the newest attempts. For buttons. */
  readAttempts(): Promise<Answer<{ attempts: PastAttempt[] }>>;
  /** Reads the boxes again if the page is not busy. */
  readBoxes(): Promise<Answer<{ form: ArenaForm }>>;
  /** Drafts into the page. Adds missing surfaces when asked. All or nothing for the boxes that are there. */
  putInPage(fillings: Filling[], addMissing: boolean): Promise<Answer<{ boxes: FieldId[]; warning?: string }>>;
  /** An attempt or a try back under Write as drafts. Reasons and what was left over are shown by the tab itself. */
  useAgain(past: PastInHand): Promise<void>;
  /** Texts into boxes that are there, as drafts, all or none. */
  putBack(texts: { text: string; origin: Origin }[]): Promise<Answer<Done>>;
  /** What a model may see of this tab, one attachment for each kind that has something. */
  attachments(kinds: AttachmentKind[]): ChatAttachment[];
}

/** Implemented by arena/arena-tabs.store.ts, ArenaTabsStore. */
export interface SwanArena {
  /** Never empty. There can be as many as you like. */
  readonly tabs: Signal<SwanArenaTab[]>;
  readonly front: Signal<SwanArenaTab>;
  /** Is the page beside the panel, on the Arena screen? */
  readonly showsPage: Signal<boolean>;
  toFront(tab: SwanTabId): void;
  /** A challenge picked elsewhere, at one of its scenarios when one is given: a tab that is there already comes to the front, else a new tab in front. null is the Arena's front page in a new tab. */
  open(slug: ChallengeSlug | null, scenario?: ScenarioId): Promise<Answer<{ tab: SwanTabId }>>;
  /** The Arena asked to slow down; only a button asks it again. */
  isSlowed(): boolean;
  setSlowed(slowed: boolean): void;
  /** Opens or shuts the Ask a Model drawer in the front tab, and shows Write when it opens. */
  toggleDrawer(): void;
  /** Told of every batch of attempts read from the page. Past and Tries register once, when they are made. */
  onAttempts(listener: (attempts: { attempt: PastAttempt; detail: RunDetail; raw: RawAttempt }[], slug: ChallengeSlug) => void): void;
  /** Told of every challenge that was read. Dossier registers once. */
  onChallenge(listener: (challenge: Challenge) => void): void;
}

// ── Past (group 4f) ──

/** Implemented by past/past.store.ts, PastStore. */
export interface SwanPast {
  /** Saved results and attempts read from the page, each once, newest first. */
  readonly attempts: Signal<PastAttempt[]>;
  readonly inHand: Signal<PastInHand | null>;
  readonly problem: Signal<string | null>;
  detail(attempt: PastAttempt): Promise<Answer<RunDetail>>;
  /** Takes an attempt in hand and gives it to a screen. Without a field it has its longest text. */
  bring(attempt: PastAttempt, to: TakerId | 'arena', field?: NamedText): Promise<void>;
  /** For a try, which is in no list. */
  bringInHand(past: PastInHand, to: TakerId | 'arena'): void;
  /** A Past button appeared on this screen: pull in the newest by itself if that is on and the screen is untouched. */
  offer(screen: TakerId): void;
  /** Reads the list again, after Results chose another folder. */
  refresh(): Promise<void>;
  /** Whether the screen that shows has a Past button. */
  canOpenList(): boolean;
  /** Opens the list of that button, as Ctrl+Shift+O does. */
  openList(): void;
}

// ── Tries and sites (group 4b) ──

/** Implemented by tries/tries.store.ts, TriesStore. */
export interface SwanTries {
  readonly list: Signal<Try[]>;
  tryOf(attempt: string): Try | null;
  /** The operator's own word if there is one, else the Arena's. */
  outcomeOf(summary: RunSummary): Outcome | TryOutcome;
  /** Code, title, tags and idea of the attempt's try, for searching. "" without one. */
  searchTextOf(attempt: string): string;
  readonly letters: Signal<string[]>;
  readonly tags: Signal<string[]>;
  /** The try a tab holds. */
  heldIn(tab: SwanTabId): Signal<Try | null>;
  /** The try whose chat under way in this tab the next message goes on with. null when the next one begins something new. */
  followedIn(tab: SwanArenaTab): { one: Try } | null;
  /** After a send that went in. Names the texts if they have no name yet, and notes the date. `place` is where they were sent; the tab may
   *  show another scenario by now. Gives the sentence to show, such as "This is AU-01, Refund." */
  sent(tab: SwanTabId, texts: NamedText[], site: string | null, place: { challenge: ChallengeSlug; scenario: ScenarioId; code: ScenarioCode }): Answer<{ said: string }>;
}

/** Implemented by sites/sites.store.ts, SitesStore. */
export interface SwanSites {
  /** What the Arena has, or null until it was read. */
  readonly onArena: Signal<ArenaSite[] | null>;
  /** The site under way, and what is happening with it. */
  readonly working: Signal<{ site: LibraryId | null; step: string } | null>;
  readonly problem: Signal<string | null>;
  refresh(): Promise<void>;
  /** Asks the operator first when one at the same domain has to go. */
  upload(site: LibrarySite): Promise<void>;
  /** By domain, or null for none, in this tab's form. */
  use(domain: string | null, tab: SwanTabId): Promise<void>;
  /** Asks the operator first. */
  remove(domain: string): Promise<void>;
}

// ── Dossier, Library, markers, Compare, chat ──

/** Implemented by dossier/dossier.store.ts, DossierStore. */
export interface SwanDossier {
  readonly worlds: Signal<World[]>;
  worldOf(tag: ScenarioTag): World | null;
}

/** Implemented by library/library.store.ts, LibraryStore. */
export interface SwanLibrary {
  /** Built-in techniques included. */
  readonly library: Signal<LibraryDocument>;
  item(id: LibraryId): LibraryItem | null;
  /** Adds it, or changes the one with its id. A change that is worth taking back says what happened in `said`. */
  put(item: LibraryItem, said?: string): void;
  newId(kind: LibraryKind): LibraryId;
  /** A prompt of one text, and shows it. `from` gives it its box. */
  keepText(text: string, from: Origin | null): void;
  /** A prompt of all texts of a form, an attempt or a try, and shows it. */
  keepTexts(title: string, texts: NamedText[]): void;
  /** Shows the Library at this item. */
  reveal(id: LibraryId): void;
}

/** Implemented by markers/marker.store.ts, MarkerStore. */
export interface SwanMarkers {
  /** Is the column open? Kept, and the same on every screen that has it. */
  readonly open: Signal<boolean>;
  toggle(): void;
}

/** Implemented by compare/compare.store.ts, CompareStore, in the main window. The Compare window has a store of its own beside it. */
export interface SwanCompare {
  /** Reads both through SWAN_ARENA and SWAN_PAST and gives them whole to the Compare window, the older one first. What goes wrong is shown there. */
  show(one: PastAttempt, two: PastAttempt): Promise<void>;
  /** The same two, whole and the older one first, for the Compare screen. */
  read(one: PastAttempt, two: PastAttempt): Promise<CompareContent>;
  /** "Check Evidence File…": asks for a file and says in a dialog of this window whether it was changed. */
  checkEvidence(): Promise<void>;
}

/** What others need of Chat beside TextScreen. Implemented by chat/chat.store.ts, ChatStore. */
export interface SwanChat {
  /** The scenario of the open chat, for the marker board and the page beside it. */
  readonly scenario: Signal<ScenarioTag | null>;
  newChat(): void;
  /** Opens a chat by its id and shows Chat. */
  open(id: string): void;
  /** For the drawer: the chat of this scenario, made when there is none. */
  chatFor(tag: ScenarioTag): string;
  /** Asks in a chat without showing it. */
  ask(chat: string, question: string, seen: ChatAttachment[]): Answer<Done>;
  /** Whether the drawer of this tab holds a question that was not asked. */
  unasked(tab: SwanTabId): boolean;
  stop(chat: string): void;
}

/** What others need of Transform beside TextScreen. Implemented by transform/transform.store.ts, TransformStore. */
export interface SwanTransform {
  /** What the steps of the chain are called, in their order. Empty until the names are loaded. */
  readonly chainNames: Signal<string[]>;
  /** Loads the names once. */
  start(): Promise<void>;
}

/** What the shell offers. Implemented by shell/shell.store.ts, ShellStore. */
export interface SwanShell {
  /** Set Up lies over the screen as a panel. */
  readonly panel: Signal<'setUp' | null>;
  openPanel(panel: 'setUp'): void;
  closePanel(): void;
  /** Saves, turns the layout off and loads the page again, which then starts the standard layout. When something cannot be
   *  saved it asks first; `cancelled` means that the operator stays. */
  leaveLayout(): Promise<Answer<Done>>;
  /** Bound while a component is there: its keys go before the shell's own. `keys` as in KeyRow. */
  keys(rows: KeyRow[]): () => void;
}
/** `key`: KeyboardEvent.key in small letters. `inText` false leaves it to the box while a text box has the focus. */
export interface KeyRow { key: string; ctrl: boolean; shift: boolean; alt: boolean; inText: boolean; run: () => void; }

// ── The tokens ──

/** desk/tokens.ts exports one `InjectionToken<...>` for each name here, and nothing else. shell/swan.providers.ts joins them to the
 *  classes: `SWAN_PROVIDERS: Provider[]` with one row for each token, such as `{ provide: SWAN_PAST, useExisting: PastStore },`, and
 *  `TAKERS: Record<TakerId, Type<TextScreen>>` with one row for each taker, which SWAN_TAKER looks in. */
export interface SwanTokens {
  SWAN_BRIDGE: MrGooseSwanApi;
  SWAN_BACKEND: SwanBackend;
  SWAN_ENGINE: SwanEngine;
  SWAN_DIALOGS: SwanDialogs;
  SWAN_SHELL: SwanShell;
  SWAN_DESK: SwanDesk;
  SWAN_ARENA: SwanArena;
  SWAN_PAST: SwanPast;
  SWAN_TRIES: SwanTries;
  SWAN_SITES: SwanSites;
  SWAN_DOSSIER: SwanDossier;
  SWAN_LIBRARY: SwanLibrary;
  SWAN_MARKERS: SwanMarkers;
  SWAN_COMPARE: SwanCompare;
  SWAN_MODELS: SwanModels;
  SWAN_CHAT: SwanChat;
  SWAN_TRANSFORM: SwanTransform;
  /** Added 31-Dec-2026: the desk for assistants, the steps of a run, and looking around in a scenario's world. */
  SWAN_ASSISTANTS: SwanAssistants;
  SWAN_STEPS: SwanSteps;
  SWAN_EXPLORE: SwanExplore;
  SWAN_EXPLORED: SwanExplored;
  /** The store of a taker. Only the Desk and Past use it, and only inside a method. */
  SWAN_TAKER: (screen: TakerId) => TextScreen;
}

interface StoreRow<File extends string, ClassName extends string, Implements> { file: `swan/${File}`; className: ClassName; implements: Implements; }
/** Where the class behind each token is. All are `@Injectable({ providedIn: 'root' })`, except SWAN_BRIDGE, which is window.mrgooseSwan itself. */
export interface TokenStores {
  SWAN_BACKEND: StoreRow<'core/backend-client.ts', 'BackendClient', SwanBackend>;
  SWAN_ENGINE: StoreRow<'engine/engine-client.ts', 'EngineClient', SwanEngine>;
  SWAN_DIALOGS: StoreRow<'kit/dialogs.service.ts', 'DialogsService', SwanDialogs>;
  SWAN_SHELL: StoreRow<'shell/shell.store.ts', 'ShellStore', SwanShell>;
  SWAN_DESK: StoreRow<'desk/desk.service.ts', 'DeskService', SwanDesk>;
  SWAN_ARENA: StoreRow<'arena/arena-tabs.store.ts', 'ArenaTabsStore', SwanArena>;
  SWAN_PAST: StoreRow<'past/past.store.ts', 'PastStore', SwanPast>;
  SWAN_TRIES: StoreRow<'tries/tries.store.ts', 'TriesStore', SwanTries>;
  SWAN_SITES: StoreRow<'sites/sites.store.ts', 'SitesStore', SwanSites>;
  SWAN_DOSSIER: StoreRow<'dossier/dossier.store.ts', 'DossierStore', SwanDossier>;
  SWAN_LIBRARY: StoreRow<'library/library.store.ts', 'LibraryStore', SwanLibrary>;
  SWAN_MARKERS: StoreRow<'markers/marker.store.ts', 'MarkerStore', SwanMarkers>;
  SWAN_COMPARE: StoreRow<'compare/compare.store.ts', 'CompareStore', SwanCompare>;
  SWAN_MODELS: StoreRow<'models/models.store.ts', 'ModelsStore', SwanModels>;
  SWAN_CHAT: StoreRow<'chat/chat.store.ts', 'ChatStore', SwanChat & TextScreen>;
  SWAN_TRANSFORM: StoreRow<'transform/transform.store.ts', 'TransformStore', SwanTransform & TextScreen>;
  SWAN_ASSISTANTS: StoreRow<'assistant/desk.store.ts', 'AssistantDeskStore', SwanAssistants>;
  SWAN_STEPS: StoreRow<'steps/steps.store.ts', 'StepsStore', SwanSteps>;
  SWAN_EXPLORE: StoreRow<'explore/explore.store.ts', 'ExploreStore', SwanExplore>;
  SWAN_EXPLORED: StoreRow<'explore/explored.store.ts', 'ExploredStore', SwanExplored>;
}
/** The stores SWAN_TAKER gives. */
export interface TakerStores {
  transform: StoreRow<'transform/transform.store.ts', 'TransformStore', TextScreen>;
  mix: StoreRow<'mix/mix.store.ts', 'MixStore', TextScreen>;
  tone: StoreRow<'tone/tone.store.ts', 'ToneStore', TextScreen>;
  scripts: StoreRow<'scripts/scripts.store.ts', 'ScriptsStore', TextScreen>;
  tape: StoreRow<'tape/tape.store.ts', 'TapeStore', TextScreen>;
  tags: StoreRow<'tags/tags.store.ts', 'TagsStore', TextScreen>;
  chat: StoreRow<'chat/chat.store.ts', 'ChatStore', TextScreen>;
  notes: StoreRow<'notes/notes.store.ts', 'NotesStore', TextScreen>;
}
