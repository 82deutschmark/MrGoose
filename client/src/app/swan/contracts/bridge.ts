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
import type { DocumentName, DocumentRead, SwanDocuments } from './documents';
import type { AnswerPart, ClaudeState, ModelQuestion, ModelServer, NetworkComputer, OpenCodeState, ServerState } from './models';
import type { Answer, Done, IsoDate, Unsubscribe } from './result';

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
   *  where it is, and the Swan tab gets another one. Eight tabs at most.
   *  When our page asks whether to leave it, it stays and the code is `unsaved`. Ask the operator, then call with `leave` true. */
  open(request: { tabId: SwanTabId; slug: string | null; leave?: boolean }): Promise<Answer<PageState>>;
  /** Lets go of the tab. Closes the Chrome tab only when it is ours. */
  close(request: { tabId: SwanTabId }): Promise<Answer<{ closed: boolean }>>;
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
}
/**
 * After the one real click.
 *   sent     the page shows a run, or the form made way for the attempt
 *   unclear  Send was pressed once and the page does not show a run. It may have gone in: say so and point to Attempts.
 * A Problem always means that Send was not pressed. Anything that goes wrong after the press is `unclear`, never a Problem.
 */
export type SendResult =
  | { result: 'sent'; at: IsoDate; cost: number | null }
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

export interface CompareSide { attempt: PastAttempt; detail: RunDetail; }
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
}

declare global {
  interface Window {
    /** Missing in a plain browser, in the Compare window and in an older desktop app. */
    mrgooseSwan?: MrGooseSwanApi;
    /** There only in the Compare window. */
    mrgooseSwanCompare?: CompareWindowApi;
  }
}
