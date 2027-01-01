/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: window.mrgooseSwan, the Swan layout's own door to the main process, and window.mrgooseSwanCompare, the short one
 *          of the Compare window. electron/swan/preload.js exposes the first and electron/swan/ipc.cjs answers it, only for
 *          the main window's main frame. Channels and files are in docs/swan-layout-contracts.md, section 3.
 * SRP/DRY check: Pass - types only. window.mrgoose is not changed. This layout uses only backendUrl, backendToken, app,
 *          mcp.status, claude.setup and, through the shared challenge picker, playwright.challenges, which reads the Arena's
 *          list. It never uses claude.send, tabs, bridge or anything else of playwright.
 */
import type { PageCallInput, PageCallName, PageCallPin, PageCallValue, ScenarioPin, SwanTabId, TabPin } from './arena-calls';
import type { PastAttempt, RunDetail } from './arena-types';
import type { ChatState, Glance } from './arena-types';
import type { PageReadInput, PageReadName, PageReadValue } from './arena-calls';
import type { DocumentName, DocumentRead, SwanDocuments } from './documents';
import type { KeptFormsValue, RunSteps } from './core';
import type { AnswerPart, ClaudeState, ModelQuestion, ModelServer, NetworkComputer, OpenCodeState, ServerState } from './models';
import type { Answer, Done, IsoDate, Unsubscribe } from './result';
import type { ExploredNote, ExploredPage, WorldSpot } from './documents';

// ── layout ──

export interface LayoutChoice { swan: boolean; }
/** The only part that answers while the layout is off. */
export interface LayoutBridge {
  /** `swan` is false when nothing was ever saved. */
  get(): Promise<Answer<LayoutChoice>>;
  /** Saves the choice and resolves once it is on disk. The page then loads itself again; main does not. */
  set(choice: LayoutChoice): Promise<Answer<LayoutChoice>>;
}

// ── documents ──

export interface DocumentsBridge {
  read<Name extends DocumentName>(name: Name): Promise<Answer<DocumentRead<Name>>>;
  /** Whole, to a temporary file, then renamed. Writes of one name run in the order asked. Refused until that name was read
   *  without a problem since the app started, so a file nobody could read is never written over. */
  write<Name extends DocumentName>(name: Name, value: SwanDocuments[Name]): Promise<Answer<{ savedAt: IsoDate }>>;
  /** For a document whose JSON is valid and whose shape is not. Renames it to "{name}-unreadable-{unix seconds}.json". */
  setAside(name: DocumentName): Promise<Answer<{ movedTo: string }>>;
}

// ── files ──

export interface FileKind { name: string; /** without a dot */ extensions: string[]; }
export interface ChosenFile { path: string; name: string; isFolder: boolean; size: number; }
export interface FilesBridge {
  /** Asks where, then writes UTF-8 without a byte order mark and with the line endings as given. `path` is null when it was cancelled. */
  saveText(request: { title: string; name: string; text: string; kinds: FileKind[] }): Promise<Answer<{ path: string | null }>>;
  /** An empty list when it was cancelled. Windows cannot offer files and folders in one dialog. */
  choose(request: { title: string; what: 'file' | 'files' | 'folder'; kinds?: FileKind[] }): Promise<Answer<{ files: ChosenFile[] }>>;
  /** A file or folder dropped on the window. One call for each. */
  dropped(file: File): Promise<Answer<ChosenFile>>;
  /** Text of a file that was just chosen or dropped, 25 MB at most, as it is: a byte order mark and the line endings stay, and a
   *  file that is not UTF-8 is a problem. Any other path is refused. */
  readText(path: string): Promise<Answer<{ text: string }>>;
  /** Shows a file that saveText wrote or choose gave. Any other path is refused. */
  showInFolder(path: string): Promise<Answer<Done>>;
  /** Opens a file of data/swan/sources, by its name there, with its usual program. One that is not a known kind of document, such
   *  as a program or a script, is only shown in its folder. */
  openSource(file: string): Promise<Answer<Done>>;
  /** Opens the folder data/swan in the file manager. */
  showSettings(): Promise<Answer<Done>>;
  /** http and https only, in the operator's own browser. */
  openLink(url: string): Promise<Answer<Done>>;
}

// ── tabs and pages ──

/** A Swan tab and the Chrome tab behind it. */
export interface PageState {
  tabId: SwanTabId;
  /** The challenge the page is on, or null for the Arena's front page and anything else. */
  slug: string | null;
  url: string; title: string;
  loading: boolean;
  /** Why the page is not there, for "The Arena did not load". */
  failed: string | null;
  /** Goes up at every load. Whatever was read before belongs to the page that is gone. */
  load: number;
  /** False for a tab that was open in Chrome already. MrGoose never closes one of those. */
  isOurs: boolean;
}
/** A line of progress from a long call, such as an upload. `call` is the callId given with it. */
export interface PageStep { tabId: SwanTabId; call: string; text: string; }

export interface PageBridge {
  /** Joins the Swan tab to a Chrome tab: one that shows this challenge and belongs to no other Swan tab, else a new one.
   *  Null opens the Arena's front page. Again with the same tab goes to that challenge; a Chrome tab that is not ours stays
   *  where it is, and the Swan tab gets another one. There can be as many tabs as you like.
   *  When our page asks whether to leave it, it stays and the code is `unsaved`. Ask the operator, then call with `leave` true. */
  open(request: { tabId: SwanTabId; slug: string | null; leave?: boolean }): Promise<Answer<PageState>>;
  /** Lets go of the tab. Closes the Chrome tab only when it is ours. */
  close(request: { tabId: SwanTabId }): Promise<Answer<{ closed: boolean }>>;
  /** Added 31-Dec-2026. There is no limit on tabs any more (docs/31-Dec-2026-mac-parity-plan.md, decision 3).
   *  Lets go of the page of a tab that was left behind, so that Chrome gives its memory back; the Swan tab stays, and `open` brings
   *  its page back. Main looks at the page first: one with a run, with text in its form, with a run that was not submitted, with a
   *  question open, or in a chat that can go on (unless `leavingChat`) stays open, and `why` says which. `closed`: the Chrome tab
   *  itself was closed; one that was only joined, and Chrome's last tab, never are. */
  rest(request: { tabId: SwanTabId; leavingChat?: boolean }): Promise<Answer<{ rested: boolean; closed: boolean; why?: string }>>;
  /** Added 31-Dec-2026. How every tab is doing whose page shows a challenge, with one question to Chrome for all of them. A page that
   *  is loading or does not answer is left out. `slug` and `load` say which page was looked at. `busy` when a chat has Chrome. */
  glances(): Promise<Answer<{ tabId: SwanTabId; slug: string; load: number; glance: Glance }[]>>;
  /** Added 31-Dec-2026. What only reads from the Arena and belongs to no tab (PageReads in arena-calls.ts), through any open page of the
   *  Arena. It runs beside the layout's own work and changes no page. */
  read<Name extends PageReadName>(name: Name, input: PageReadInput<Name>): Promise<Answer<PageReadValue<Name>>>;
  /** `leave` and `unsaved` as in open. */
  reload(pin: TabPin, leave?: boolean): Promise<Answer<PageState>>;
  states(): Promise<Answer<PageState[]>>;
  /** Brings the real Chrome window forward with this tab in front. `quiet` only puts the tab in front of its window. */
  bringForward(request: { tabId: SwanTabId; quiet?: boolean }): Promise<Answer<Done>>;
  /** One helper call. See arena-calls.ts and docs/swan-layout-contracts.md, section 4. `callId` is for onStep and stop. */
  call<Name extends PageCallName>(name: Name, pin: PageCallPin<Name>, input: PageCallInput<Name>, callId?: string): Promise<Answer<PageCallValue<Name>>>;
  /** Stops at the next safe point. The call then answers `cancelled`. What the page has taken by then stays. */
  stop(callId: string): Promise<Answer<Done>>;
  onState(listener: (state: PageState) => void): Unsubscribe;
  onStep(listener: (step: PageStep) => void): Unsubscribe;
}

// ── picture and input ──

/** One picture of the page. `width` and `height` are the page's own size in CSS pixels, whatever size the JPEG has. */
export interface PageFrame { tabId: SwanTabId; jpeg: Uint8Array; width: number; height: number; at: IsoDate; }
/** Which way the picture works on this computer. `still`: only on request; then input is refused and bringForward is the way. */
export type PictureMode = 'live' | 'still';
export interface PictureBridge {
  /** Frames of this tab from now on, one tab at a time: starting another ends the one before. Sizes are CSS pixels of the slot. */
  start(request: { tabId: SwanTabId; width: number; height: number; scale: number }): Promise<Answer<{ mode: PictureMode }>>;
  stop(): Promise<Answer<Done>>;
  still(request: { tabId: SwanTabId }): Promise<Answer<PageFrame>>;
  /** A frame that comes while the last one is still being drawn is dropped by the listener, not queued. */
  onFrame(listener: (frame: PageFrame) => void): Unsubscribe;
}

export interface InputModifiers { ctrl: boolean; shift: boolean; alt: boolean; }
/** x and y are CSS pixels of the page, so the client scales them by PageFrame.width over the drawn width. */
export type PageInput =
  | { type: 'down' | 'up'; x: number; y: number; button: 'left' | 'right' | 'middle'; clicks: number; modifiers: InputModifiers }
  | { type: 'move'; x: number; y: number; modifiers: InputModifiers }
  | { type: 'wheel'; x: number; y: number; dx: number; dy: number; modifiers: InputModifiers }
  /** `key` and `code` as in KeyboardEvent. */
  | { type: 'keydown' | 'keyup'; key: string; code: string; modifiers: InputModifiers }
  /** Typed or pasted text, whole. */
  | { type: 'text'; text: string };
export interface InputBridge {
  /** The operator's own hand on the page, in this order. The client passes on only events with `isTrusted` true, and no
   *  store, assistant or model answer may call this.
   *  It never presses the page's own Send. Main looks before every press and release of a mouse button, every key and every
   *  text, and does not pass on one that would send. It then drops the rest of `events` and answers with the code `use-send`
   *  and "Use the app's Send button. The picture does not press the page's own Send.". What would answer the page's question
   *  after Send is refused too, with a sentence and no code; bringForward is the way then. The rules are in
   *  docs/swan-layout-contracts.md, section 5 point 7. `text` is put in as text; one of line breaks alone counts as Enter in
   *  a box of one line. */
  pass(request: { tabId: SwanTabId; events: PageInput[] }): Promise<Answer<Done>>;
}

// ── send ──

/** A box as the app shows it at the press. */
export interface SentBox { key: string; place: string; service: string; value: string; }
export interface SendRequest {
  pin: ScenarioPin;
  /** A new UUID for each press of the button. One that was used before is refused, so a repeated message cannot send twice. */
  sendId: string;
  /** Every box of the form the operator is looking at, empty ones too. */
  boxes: SentBox[];
  /** The models shown beside the button. The page must have exactly these set up. */
  models: string[];
  /** Glance.site as the app shows it: "" for none, null when the form has no choice of sites. The page must have exactly this one. */
  site: string | null;
  /** PageState.load when the form was read. */
  load: number;
  /** Added 31-Dec-2026. Glance.chat as the app saw it: the page then has to be in that same chat, and as far as it was. Leave it
   *  out, or give null, where the page is no chat. */
  chat?: Pick<ChatState, 'id' | 'begun'> | null;
  /** Added 31-Dec-2026. The asker knows the answer `missed`. Without it a click that certainly missed is answered as `unclear`. */
  knowsMissed?: boolean;
}
/**
 * After the one real click.
 *   sent     the page shows a run, or the form made way for the attempt
 *   missed   (added 31-Dec-2026, only with `knowsMissed`) it is certain that no click got through to Send, so nothing was sent.
 *            The whole send, with all its checks, may be done once more under a new sendId, and only once.
 *   unclear  Send was pressed once and the page does not show a run. It may have gone in: say so and point to Attempts.
 * A Problem always means that Send was not pressed. Anything that goes wrong after the press is `unclear`, never a Problem.
 */
export type SendResult =
  | { result: 'sent'; at: IsoDate; cost: number | null }
  | { result: 'missed'; at: IsoDate; cost: number | null; /** always "" */ said: string }
  | { result: 'unclear'; at: IsoDate; cost: number | null; /** the page's own words, or "" */ said: string };
export interface SendBridge {
  /** The only way to press Send, for the picture too. Called from one place, the Send button's own click handler. */
  press(request: SendRequest): Promise<Answer<SendResult>>;
}

// ── models ──

/**
 * Claude Code, OpenCode and the servers on the operator's own computers, all asked by the main process. It holds the list of servers
 * and their keys (safeStorage) in data/swan/model-servers.json. No call ever gives a key back, and no sentence holds one.
 * Only addresses on the operator's own computers and network are taken (map-chat-models.md, G1), checked again at each
 * question; a redirect is refused. Built in electron/swan/models.cjs, claude-plain.cjs and opencode-plain.cjs.
 */
export interface ModelsBridge {
  /** Asks Claude Code itself; no model is asked. Read again at each call. */
  claude(): Promise<Answer<ClaudeState>>;
  /** Asks the OpenCode service on this computer for its models; no model is asked. One that is off is a value, not a problem. */
  openCode(): Promise<Answer<OpenCodeState>>;
  /** Starts that service, which stays on after this app closes. Answers with how it stands then. */
  startOpenCode(): Promise<Answer<OpenCodeState>>;
  servers(): Promise<Answer<{ servers: ModelServer[] }>>;
  /** `key` left out for none. Takes an address as it was typed. */
  add(request: { url: string; name: string; key?: string }): Promise<Answer<{ servers: ModelServer[] }>>;
  /** Only one that was added or found. It is remembered, so that the network does not bring it back by itself. */
  remove(request: { url: string }): Promise<Answer<{ servers: ModelServer[] }>>;
  /** null takes the key away. */
  setKey(request: { url: string; key: string | null }): Promise<Answer<{ servers: ModelServer[] }>>;
  /** Asks one server for its models. A server that is off or refuses is a value, not a problem. */
  look(request: { url: string }): Promise<Answer<ServerState>>;
  /** Answers when the model is loaded, which can take minutes. A load that is under way already is waited for, never begun twice. */
  load(request: { url: string; model: string }): Promise<Answer<ServerState>>;
  /** Stops waiting for it: `load` answers `cancelled`. The server may still finish loading. */
  stopLoading(request: { url: string; model: string }): Promise<Answer<Done>>;
  unload(request: { url: string; instance: string }): Promise<Answer<ServerState>>;
  /** Starts LM Studio's server on this computer. */
  start(): Promise<Answer<ServerState>>;
  /** The operator's own computers on Tailscale. A problem when it is not installed or not connected. */
  network(): Promise<Answer<{ computers: NetworkComputer[] }>>;
  /** Looks for servers on one of them and adds what it finds. `byHand` false leaves out those the operator removed. */
  searchComputer(request: { address: string; byHand: boolean }): Promise<Answer<{ found: number; servers: ModelServer[] }>>;

  /** Answers at once. From then on everything comes through onPart, up to one `end`. After a Problem no part comes. */
  ask(question: ModelQuestion): Promise<Answer<Done>>;
  /** Ends the request to the server, or Claude Code itself. The answer closes with `end` and the outcome `stopped`. */
  stop(request: { requestId: string }): Promise<Answer<Done>>;
  onPart(listener: (event: { requestId: string; part: AnswerPart }) => void): Unsubscribe;
}

/** The pictures of a chat, in data/swan/pictures. The page makes them small enough (map-chat-models.md, A10). Built in electron/swan/pictures.cjs. */
export interface PicturesBridge {
  /** 5,000,000 bytes at most, and really a picture of that type. The name given back is a new UUID and ".png" or ".jpg". */
  save(request: { bytes: Uint8Array; type: 'image/png' | 'image/jpeg' }): Promise<Answer<{ file: string }>>;
  read(request: { file: string }): Promise<Answer<{ bytes: Uint8Array; type: 'image/png' | 'image/jpeg' }>>;
  /** With the system's own viewer. */
  open(request: { file: string }): Promise<Answer<Done>>;
  /** Those of a deleted chat. One that is gone already is no problem. */
  remove(request: { files: string[] }): Promise<Answer<Done>>;
}

// ── compare ──

export interface CompareSide { attempt: PastAttempt; detail: RunDetail; /** What the agent did, or why that is not known (31-Dec-2026). */ steps?: RunSteps; noSteps?: string; }
/** What the Compare window shows. Both attempts are given whole, so that window reads nothing itself. `first` is the older one. */
export type CompareContent = { state: 'working' } | { state: 'pair'; first: CompareSide; second: CompareSide } | { state: 'failed'; sentence: string };
export interface CompareBridge {
  /** Opens the window or brings it forward, with this in it. 1000 x 720, at least 420 x 320, titled "Compare". Main closes it
   *  with the main window and when the layout is turned off. It is not opened again at the next start. */
  show(content: CompareContent): Promise<Answer<Done>>;
}

/** window.mrgooseSwanCompare: all that the Compare window can do. Exposed by electron/swan/compare-preload.js, answered by
 *  electron/swan/compare-window.cjs for that window's main frame only. It has neither window.mrgoose nor window.mrgooseSwan. */
export interface CompareWindowApi {
  /** What was shown last. */
  take(): Promise<Answer<CompareContent>>;
  onContent(listener: (content: CompareContent) => void): Unsubscribe;
  /** Asks where, then writes the text byte for byte as UTF-8. `path` is null when it was cancelled. */
  saveEvidence(request: { name: string; text: string }): Promise<Answer<{ path: string | null }>>;
  /** Only a file that saveEvidence wrote in this window. */
  showInFolder(path: string): Promise<Answer<Done>>;
}

// ── kept forms and steps (added 31-Dec-2026 by Claude Mythos 5.2) ──

/**
 * What is kept of each Arena tab's form, in data/swan/forms: one file for each tab, so that writing one never touches another's.
 * Built in electron/swan/forms.cjs after the Mac's FormStore. What is kept and when is core/kept-forms.ts; the client's side is
 * arena/kept-forms.store.ts, and nothing else calls these.
 */
export interface FormsBridge {
  /** `kept` is null when there is no file. It is null too when `unreadable` is true: there is a file, and it could not be read or
   *  is no JSON of this kind. That file stays where it is until the next write. Whether the shape is right is for KeptForms.read. */
  read(tab: SwanTabId): Promise<Answer<{ kept: KeptFormsValue | null; unreadable: boolean }>>;
  /** Whole, to a temporary file, then renamed. The writes of one tab run in the order asked. null means that nothing is left to keep,
   *  and the file goes. `settingAside` is for a file that could not be read: it is renamed first, to
   *  "unreadable-{unix seconds}-{first 8 of the tab}.json", which is given back as `aside`, and it is never written over. */
  write(tab: SwanTabId, value: KeptFormsValue | null, settingAside?: boolean): Promise<Answer<{ aside: string | null }>>;
  /** The tabs that something is kept of, for when the list of tabs itself is lost. */
  tabs(): Promise<Answer<{ tabs: SwanTabId[] }>>;
}

/**
 * The steps of each attempt whose result was opened, in data/swan/steps: one file for each run, by the attempt's id. Built in
 * electron/swan/steps.cjs after the Mac's StepStore. The client's side is steps/steps.store.ts, and nothing else calls these.
 * An id that is not 1 to 120 letters, digits, hyphens and underscores gets no file.
 */
export interface StepsBridge {
  /** null when nothing is kept, and also for a file that cannot be read: the Arena still has the same steps. */
  kept(request: { id: string }): Promise<Answer<{ steps: RunSteps | null }>>;
  /** Whole, to a temporary file, then renamed. `kept` is false for an id that gets no file. */
  keep(request: { id: string; steps: RunSteps }): Promise<Answer<{ kept: boolean }>>;
  /** For every run kept here, by its id, a short text that changes when its steps do: "kept {when written} {size}". Opens no file. */
  stamps(): Promise<Answer<{ stamps: Record<string, string> }>>;
  /** The tools called in those of these runs that are kept here, by id and in the order called, with the names as the Arena has
   *  them. A kept run without a tool has an empty list; one that is not kept is left out. */
  tools(request: { ids: string[] }): Promise<Answer<{ tools: Record<string, string[]> }>>;
}

// ── assistant ──

/** One use of a tool by an assistant such as Claude Code, as electron/swan/assistant.cjs hands it to the window. `title` is what
 *  the list of calls names the tool; `arguments` stay as they came, and the tool itself reads them (assistant/tool-call.ts);
 *  `by` is the assistant's name, or null when it gave none. */
export interface ToolCall { id: string; tool: string; title: string; arguments: Record<string, unknown>; by: string | null; }
/** What a tool gave back: text for the assistant, or a sentence about what went wrong. */
export interface ToolAnswer { text: string; failed: boolean; }
/** The line from an assistant to the open app. Implemented by electron/swan/assistant.cjs; only assistant/desk.store.ts uses it. */
export interface AssistantBridge {
  /** Opens the private line for assistants, or closes it. A problem when it cannot be opened, as while another copy of the app has it. */
  setOn(on: boolean): Promise<Answer<{ on: boolean }>>;
  /** The answer to the call with this id. */
  answer(id: string, answer: ToolAnswer): Promise<Answer<Done>>;
  onCall(listener: (call: ToolCall) => void): Unsubscribe;
}

// ── world (added 31-Dec-2026 by Claude Mythos 5.2, after the Mac's WorldCopy, WorldSite, WorldWalk and ExploreModel) ──

/** How a live copy of a scenario's world is. `opening` comes with what is happening now. `over`: there was a copy, and it has run
 *  out. `failed` comes with the reason, which is often the Arena's own. */
export type WorldCopyState = { kind: 'opening'; step: string } | { kind: 'open' } | { kind: 'over' } | { kind: 'failed'; reason: string };
/** Reading every page: the site it is at, all the sites it reads one after the other, how many pages of this site it has so far,
 *  and how many the sites before it gave. */
export interface WorldReading { site: string; all: string[]; count: number; before: number; }
/**
 * One live copy, as the main process has it. Its id is "{slug}|{scenario}" of `spot` (spotId in core/explored.ts).
 * `names`: its sites, once it is open. `said`: the Arena's own words about the copy, without any address. `reading`: null while
 * nothing reads every page. `told`: the last thing that happened in it, such as what came of a reading, or null.
 */
export interface WorldCopy { spot: WorldSpot; state: WorldCopyState; names: string[]; said: string; began: IsoDate; reading: WorldReading | null; told: string | null; }
/** `ref`: "L1", "L2" and so on, as it stands behind the link in the text. `path`: where it goes, without the copy's token. */
export interface WorldLink { ref: string; label: string; path: string; }
/** `ref`: "B1" and so on. `isPlace` is true for one that seems to lead somewhere, such as a tab or a channel in the side bar. */
export interface WorldControl { ref: string; label: string; isPlace: boolean; }
/** A page of a site, as text. Whatever posts, sends, saves, deletes or votes has no number and is named as a button that is left alone. */
export interface WorldPage { site: string; title: string; path: string; text: string; links: WorldLink[]; controls: WorldControl[]; }
/** Who reads. Each has pages of their own, so an assistant never moves the page the operator is looking at. */
export type WorldReader = 'you' | 'assistant';
/** Something that was found in a copy and is to be kept in explored.json: a note, or the pages of one site. `sites` and `mark`
 *  are the world's, by which the store knows which scenarios share it. `isWhole` is false for a reading that ended early. */
export type WorldFound = { id: string; spot: WorldSpot; sites: string[]; mark: string[] }
  & ({ note: Pick<ExploredNote, 'by' | 'site' | 'path' | 'text'>; pages?: undefined } | { pages: ExploredPage[]; isWhole: boolean; note?: undefined });

/**
 * Looking around in the scenarios' made-up worlds. A copy has an Arena page of its own in the shared Chrome, which is none of the
 * operator's tabs; its sites open in pages of the app. Nothing here types, posts, sends or deletes in a world. At most three copies
 * at a time, and one for each scenario. `spot` in a request is the copy's id. Built in electron/swan/world.cjs; the client's side
 * is explore/explore.store.ts, and nothing else calls these.
 */
export interface WorldBridge {
  /** The scenario's copy: the one there is while it lives, or a new one, which answers at once as `opening`. When three are open,
   *  one that no window shows and nobody used for two minutes makes room; else the problem names the three. */
  open(spot: WorldSpot): Promise<Answer<WorldCopy>>;
  /** Ends a copy: the Arena's window for it is closed, and every page of it. */
  close(request: { spot: string }): Promise<Answer<Done>>;
  states(): Promise<Answer<WorldCopy[]>>;
  /** A page of a site: the one that is showing, or another by its `path`. `site` is its name or the start of it, and may be left
   *  out when there is only one. `withNumbers` false leaves [L1] and [B1] out of the text. */
  read(request: { spot: string; site?: string; path?: string; reader?: WorldReader; withNumbers?: boolean }): Promise<Answer<WorldPage>>;
  /** Follows a link or presses a control by its number from the last reading of the same reader, and reads what is there then. */
  press(request: { spot: string; site?: string; ref: string; reader?: WorldReader }): Promise<Answer<WorldPage>>;
  /** The world's sites and what it is told by, worked out once. `mark` is empty when its pages could not be read. */
  mark(request: { spot: string }): Promise<Answer<{ sites: string[]; mark: string[] }>>;
  /** The text of the page the operator has open at this site, as a note by "You". It comes through onFound; `told` says how it went. */
  saveSeen(request: { spot: string; site?: string }): Promise<Answer<Done>>;
  /** Reads these sites one after the other, or all of them, up to 40 pages each and each page once. Answers at once; `reading`
   *  says how far it is, each site's pages come through onFound, and `told` says what came of it. Does nothing while one is going. */
  readAll(request: { spot: string; sites?: string[] }): Promise<Answer<Done>>;
  /** What was read so far is kept. */
  stopReading(request: { spot: string }): Promise<Answer<Done>>;
  /** What came of the last reading of a site, given once and then null. For an assistant that asked for it. */
  takeOutcome(request: { spot: string; site: string }): Promise<Answer<{ told: string | null }>>;
  /** What was found and is not known to be kept yet. The store asks once, when it starts. */
  waiting(): Promise<Answer<WorldFound[]>>;
  /** The store's word on one of them: kept, or with `problem` why not. */
  kept(request: { id: string; problem?: string }): Promise<Answer<Done>>;
  onState(listener: (copy: WorldCopy) => void): Unsubscribe;
  /** The copy with this id is closed and forgotten. */
  onGone(listener: (gone: { spot: string }) => void): Unsubscribe;
  onFound(listener: (found: WorldFound) => void): Unsubscribe;
}

// ── closing ──

export interface ClosingBridge {
  /** Called before the window closes or loads again. Main waits for the promise, two seconds at most. One listener: the Desk's. */
  onFlush(listener: () => Promise<void>): Unsubscribe;
}

export interface MrGooseSwanApi {
  /** Chrome has a screen of its own, so the app does not show the page. Holds until the app is started again. */
  twoScreens?: boolean;
  layout: LayoutBridge; documents: DocumentsBridge; files: FilesBridge; page: PageBridge;
  picture: PictureBridge; input: InputBridge; send: SendBridge;
  models: ModelsBridge; pictures: PicturesBridge; compare: CompareBridge; closing: ClosingBridge;
  /** Added 31-Dec-2026: the line from an assistant to the desk that answers. */
  assistant: AssistantBridge;
  /** Added 31-Dec-2026: the files of kept forms and of steps. */
  forms: FormsBridge; steps: StepsBridge;
  /** Added 31-Dec-2026: looking around in a scenario's world. */
  world: WorldBridge;
}

declare global {
  interface Window {
    /** Missing in a plain browser, in the Compare window and in an older desktop app. */
    mrgooseSwan?: MrGooseSwanApi;
    /** There only in the Compare window. */
    mrgooseSwanCompare?: CompareWindowApi;
  }
}
