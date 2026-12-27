/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The calls a screen may make on an Arena page, by name, with what goes in and what comes out. The client calls
 *          them through window.mrgooseSwan.page.call; electron/swan/swan-bridge.cjs answers them with arena-page.js.
 *          Rules for every call are in docs/swan-layout-contracts.md, section 4.
 * SRP/DRY check: Pass - types only. Send is not in this list on purpose: it is a call of its own in bridge.ts.
 */
import type { ArenaForm, ArenaSite, Challenge, ChallengeSlug, Energy, FormField, Glance, RawAttempt, ScenarioId } from './arena-types';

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
  /** Newest first, 50 to a page, pages from 1. */
  attempts: CallShape<TabPin, { page: number }, { attempts: RawAttempt[]; more: boolean }>;
  /** Only the energy, read again. */
  energy: CallShape<TabPin, Nothing, { energy: Energy | null }>;
  glance: CallShape<TabPin, Nothing, Glance>;
  /** The form without unfolding: `folded` instead of a form when a surface is folded. */
  peek: CallShape<TabPin, Nothing, { folded: true } | { folded: false; form: ArenaForm }>;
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
  /** An empty form in place of an attempt, with the page's own New button. */
  fresh: CallShape<TabPin, Nothing, { form: ArenaForm }>;
  /** One model under test. */
  model: CallShape<ScenarioPin, { name: string }, { model: string }>;
  /** Several: presses the page's Launch Batch, which stages exactly these models and sends nothing. Two or more names. */
  /** `skipped`: models the Arena has closed right now, which were left out. */
  batch: CallShape<ScenarioPin, { names: string[] }, { model: string; skipped?: string[] }>;
  /** Hands in every finished run on the page for judging, and answers the page's own question about it. Starts no run. */
  handIn: CallShape<ScenarioPin, Nothing, { count: number; cost: number }>;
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

export type PageCallName = keyof PageCalls;
export type PageCallPin<Name extends PageCallName> = PageCalls[Name]['pin'];
export type PageCallInput<Name extends PageCallName> = PageCalls[Name]['input'];
export type PageCallValue<Name extends PageCallName> = PageCalls[Name]['value'];
