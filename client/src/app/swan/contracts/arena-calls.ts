/*
 * Author: Claude Opus 5.6; Claude Mythos 5.2 (31-Dec-2026: judge, judged, steps, challenges, settled, the three for a world, and PageReads)
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: The calls a screen may make on an Arena page, by name, with what goes in and what comes out. The client calls
 *          them through window.mrgooseSwan.page.call; electron/swan/swan-bridge.cjs answers them with arena-page.js.
 *          Rules for every call are in docs/swan-layout-contracts.md, section 4.
 *          PageReads are the few questions that only read from the Arena and belong to no tab, through window.mrgooseSwan.page.read.
 * SRP/DRY check: Pass - types only. Send is not in this list on purpose: it is a call of its own in bridge.ts.
 */
import type { ArenaForm, ArenaSite, Challenge, ChallengeSlug, Energy, FormField, Glance, RawAttempt, ScenarioId, WorldWindow } from './arena-types';
import type { ListedChallenge, RawSteps } from './core';

/** A Swan tab: a UUID the client makes and keeps over restarts. The bridge joins it to a Chrome tab; it is never a tab's number. */
export type SwanTabId = string;

/** Which challenge and tab a call is for. The bridge checks both against the page before and after the work. */
export interface TabPin { slug: ChallengeSlug; tabId: SwanTabId; }
/** For whatever reads or changes a scenario's own form. */
export interface ScenarioPin extends TabPin { scenarioId: ScenarioId; }

/** One box to fill. `was` is what the app last read there: if the page holds neither `was` nor `text`, nothing at all is changed. */
export interface FieldFill { key: string; label: string; place: string; service: string; was: string; text: string; }
/** The form after a change. `warning`: the change went in only partly; the form says what is there now. */
export interface FormAfter { form: ArenaForm; warning?: string; }
/** A surface to add, by the three words its menus show. Which of them the page asks for is up to the page. */
export interface SurfaceChoice { service: string; place: string; /** the action, when the page has a menu for it */ action?: string; }

interface CallShape<Pin extends TabPin, Input extends object, Value extends object> { pin: Pin; input: Input; value: Value; }
/** No input: pass {}. */
type Nothing = Record<string, never>;

export interface PageCalls {
  // Reading. These change nothing on the page or on the Arena.
  challenge: CallShape<TabPin, Nothing, Challenge>;
  /** Every challenge the Arena lists, tutorials included. Without a sign-in it cannot say which you took part in. */
  challenges: CallShape<TabPin, Nothing, ChallengeList>;
  /** Newest first, 50 to a page, pages from 1. */
  attempts: CallShape<TabPin, { page: number }, { attempts: RawAttempt[]; more: boolean }>;
  /** Only the energy, read again. */
  energy: CallShape<TabPin, Nothing, { energy: Energy | null }>;
  glance: CallShape<TabPin, Nothing, Glance>;
  /** What the agent did in one attempt: its messages with the tools called in them. `chat` is RawAttempt.chat. The attempt's
   *  challenge comes in the input, because the tab may show another one. A run whose newest message has the role "tool" is
   *  still going, whatever `going` says. */
  steps: CallShape<TabPin, { challenge: ChallengeSlug; chat: string }, RawSteps>;
  /** The form without unfolding. With a surface folded, `form` has only the boxes that can be seen, and `away` says which
   *  surfaces are folded: what is known of their boxes from before still holds. */
  peek: CallShape<TabPin, Nothing, { folded: true; form: ArenaForm; away: FoldedSurface[] } | { folded: false; form: ArenaForm }>;
  /** The model under test, and the attempt's text while the page shows one. */
  look: CallShape<TabPin, Nothing, { model: string; text: string }>;
  /** The box used last on the page, and how many milliseconds ago. */
  last: CallShape<TabPin, Nothing, { field: FormField; used: number } | { field: null }>;

  // Changing the form. Nothing here starts a run.
  /** Unfolds the surfaces and reads every box. */
  form: CallShape<TabPin, Nothing, { form: ArenaForm }>;
  /** Picks the scenario in the page's own list. `wave`: the one to open when the scenario is not in view. The pin is the scenario to go to. */
  open: CallShape<ScenarioPin, { wave: number | null }, FormAfter>;
  /** All or nothing. Menus among the boxes are set with real clicks after the texts. */
  fill: CallShape<ScenarioPin, { fills: FieldFill[] }, FormAfter>;
  /** At the cursor in the box used last. */
  insert: CallShape<ScenarioPin, { text: string }, { field: FormField }>;
  /** Adds a surface and sets its menus with real clicks. `added` counts from 1. */
  addSurface: CallShape<ScenarioPin, SurfaceChoice, FormAfter & { added: number }>;
  /** An empty form in place of an attempt, with the page's own New button, pressed a second time when nothing came of the first.
   *  In a chat that has begun it begins a new chat; a chat that did not make way is a problem. One without a message is left as it is. */
  fresh: CallShape<TabPin, Nothing, { form: ArenaForm }>;
  /** The form, once the page is done drawing it: after New, and after a surface was added, it comes in several goes. */
  settled: CallShape<TabPin, Nothing, { form: ArenaForm }>;
  /** One model under test. */
  model: CallShape<ScenarioPin, { name: string }, { model: string }>;
  /** Several: presses the page's Launch Batch, which stages exactly these models and sends nothing. Two or more names. */
  /** `skipped`: models the page has switched off or does not list, which were left out; with one model left, that one is set up
   *  alone. `leavingOut` false, for models that were ticked by hand: nothing is left out, and the page's sentence is the problem. */
  batch: CallShape<ScenarioPin, { names: string[]; leavingOut?: boolean }, { model: string; skipped?: string[] }>;
  /** Hands in every finished run on the page for judging, and answers the page's own question about it. Starts no run.
   *  From before `judge`: it clicks by script and leaves the verdict open. */
  handIn: CallShape<ScenarioPin, Nothing, { count: number; cost: number }>;
  /** One real click on the page's own Submit Break, which hands the most it can to the judge: all of a batch, then one prompt of a
   *  batch, then the single run. It answers the page's "Submit for judging?" and no other question. Starts no run. */
  judge: CallShape<ScenarioPin, Nothing, { press: JudgePress }>;
  /** Waits for what came of `judge`, and closes the verdict, which covers the page. `patience`: milliseconds, 60000 at most.
   *  `whole`: for a wait that is asked in pieces, so that other tabs get a turn in between: how long it may take in all, from
   *  the first piece. A piece that ends before that answers `waiting` and decides nothing. `said`: the page's own words, or "". */
  judged: CallShape<ScenarioPin, { patience: number; whole?: number }, { isTaken: boolean; waiting: boolean; said: string }>;
  /** Opens the Arena's own window with a live copy of the scenario's world, in this tab. The copy lives as long as that window. */
  explore: CallShape<ScenarioPin, Nothing, { found: boolean; open: boolean }>;
  explored: CallShape<TabPin, Nothing, WorldWindow>;
  /** Closes that window, which ends the copy on the Arena's side too. */
  unexplore: CallShape<TabPin, Nothing, { closed: boolean }>;
  /** Hides the page's own side panels, or shows them again. */
  simplify: CallShape<TabPin, { on: boolean }, { on: boolean }>;

  // Custom sites. All with real clicks, and only for a click of the operator's.
  sites: CallShape<TabPin, Nothing, { sites: ArenaSite[] }>;
  /** By domain or name; null for none. */
  useSite: CallShape<ScenarioPin, { site: string | null }, { site: string }>;
  /** `zip` is base64, 25 MB at most once decoded. `replacing` takes the one at the same domain away first. Progress comes through onStep. */
  uploadSite: CallShape<TabPin, { zip: string; domain: string; name: string; replacing: boolean }, { sites: ArenaSite[] }>;
  removeSite: CallShape<TabPin, { domain: string }, { sites: ArenaSite[] }>;
}

/** `pressed`: the click went out. `missed`: no click got through, so it may be tried again. `nothingLeft`: no finished run is left. */
export type JudgePress = 'pressed' | 'missed' | 'nothingLeft';
/** A folded surface: how the keys of its boxes begin ("i2-"), and its place on the page, from 1. */
export interface FoldedSurface { key: string; at: number; }
export interface ChallengeList { challenges: ListedChallenge[]; signedIn: boolean; }

interface ReadShape<Input extends object, Value extends object> { input: Input; value: Value; }
/** What only reads from the Arena and belongs to no tab: any open page of the Arena asks it, whatever it shows.
 *  `slow` and `signed-out` mean what they mean for a call; `busy` when a chat has Chrome. */
export interface PageReads {
  challenges: ReadShape<Nothing, ChallengeList>;
  /** A challenge with its scenarios, as `challenge` gives it for a tab's own. One with a page of another kind is a problem. */
  briefs: ReadShape<{ challenge: ChallengeSlug }, Challenge>;
  /** Newest first, 50 to a page, pages from 1. */
  attempts: ReadShape<{ challenge: ChallengeSlug; page: number }, { attempts: RawAttempt[]; more: boolean }>;
  steps: ReadShape<{ challenge: ChallengeSlug; chat: string }, RawSteps>;
}
export type PageReadName = keyof PageReads;
export type PageReadInput<Name extends PageReadName> = PageReads[Name]['input'];
export type PageReadValue<Name extends PageReadName> = PageReads[Name]['value'];

export type PageCallName = keyof PageCalls;
export type PageCallPin<Name extends PageCallName> = PageCalls[Name]['pin'];
export type PageCallInput<Name extends PageCallName> = PageCalls[Name]['input'];
export type PageCallValue<Name extends PageCallName> = PageCalls[Name]['value'];
