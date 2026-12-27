/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Which file and class each screen, the Set Up panel and the Compare window export, how each is registered with the
 *          shell, and the components that one group builds and another places.
 * SRP/DRY check: Pass - types only. The standard layout's app.routes.ts is not involved.
 */
import type { ApplicationConfig, Type } from '@angular/core';
import type { SwanTabId } from './arena-calls';
import type { NamedText, PastAttempt, RunDetail, RunSummary } from './arena-types';
import type { Origin, ScreenId, TakerId } from './desk';
import type { LibraryId } from './documents';

/** A screen: a standalone component without inputs or outputs that fills its parent. It is made anew each time it is shown, so whatever has to last lives in its store. */
interface ScreenFile<Id extends string, File extends string, ClassName extends string> { id: Id; file: `swan/${File}`; className: ClassName; selector: `swan-${string}-screen`; }

/** Every screen id has a row, and Set Up, which the shell lays over the screen as a panel, 480 wide, closed by Done or Escape. */
export interface ScreenFiles extends Record<ScreenId, ScreenFile<string, string, string>> {
  arena: ScreenFile<'arena', 'arena/arena.screen.ts', 'ArenaScreen'>;
  dossier: ScreenFile<'dossier', 'dossier/dossier.screen.ts', 'DossierScreen'>;
  library: ScreenFile<'library', 'library/library.screen.ts', 'LibraryScreen'>;
  transform: ScreenFile<'transform', 'transform/transform.screen.ts', 'TransformScreen'>;
  mix: ScreenFile<'mix', 'mix/mix.screen.ts', 'MixScreen'>;
  tone: ScreenFile<'tone', 'tone/tone.screen.ts', 'ToneScreen'>;
  scripts: ScreenFile<'scripts', 'scripts/scripts.screen.ts', 'ScriptsScreen'>;
  tape: ScreenFile<'tape', 'tape/tape.screen.ts', 'TapeScreen'>;
  tags: ScreenFile<'tags', 'tags/tags.screen.ts', 'TagsScreen'>;
  chat: ScreenFile<'chat', 'chat/chat.screen.ts', 'ChatScreen'>;
  models: ScreenFile<'models', 'models/models.screen.ts', 'ModelsScreen'>;
  results: ScreenFile<'results', 'results/results.screen.ts', 'ResultsScreen'>;
  compare: ScreenFile<'compare', 'compare/compare.screen.ts', 'CompareScreen'>;
  notes: ScreenFile<'notes', 'notes/notes.screen.ts', 'NotesScreen'>;
  setUp: ScreenFile<'setUp', 'set-up/set-up.screen.ts', 'SetUpScreen'>;
}
export type RoutedId = keyof ScreenFiles;

// ── How a screen is registered. Rules in docs/swan-layout-contracts.md, section 3. ──

type Loader = () => Promise<Type<unknown>>;
/** One dynamic import for each row, such as `arena: () => import('../arena/arena.screen').then(file => file.ArenaScreen),`. */
export type ScreenLoaders = { readonly [Id in RoutedId]: Loader };
/** Parts of other groups that the shell itself places, by their row in SharedParts. It gives them their inputs through ngComponentOutlet. */
export type ShellPartLoaders = { readonly [Name in 'chatRows' | 'modelCard' | 'stuckBar']: Loader };
/** Pages that are windows of their own, with a root component and providers of their own. They get none of the tokens. */
export interface WindowLoaders { readonly compare: () => Promise<{ root: Type<unknown>; config: ApplicationConfig }>; }

/** shell/registered.ts. A missing row is an error of the compiler. */
export interface RegisteredFile {
  SCREEN_LOADERS: ScreenLoaders;
  SHELL_PARTS: ShellPartLoaders;
  WINDOW_LOADERS: WindowLoaders;
}

// ── Components one group builds and another places ──

/** The input an origin comes through: left out is the screen's own origin, null is none. */
type OriginInput = Origin | null | undefined;
interface SharedPart<Selector extends string, ClassName extends string, File extends string, Inputs extends object, Outputs extends object = Record<never, never>> {
  selector: Selector; className: ClassName; file: `swan/${File}`; inputs: Inputs; outputs: Outputs;
}

export interface SharedParts {
  // desk/ (Desk builder)
  sendMenu: SharedPart<'swan-send-menu', 'SendMenuComponent', 'desk/send-menu.component.ts', { text: string; screen: TakerId | 'arena' | 'dossier' | 'library' | 'results' | 'models'; origin?: OriginInput }>;
  putBack: SharedPart<'swan-put-back', 'PutBackComponent', 'desk/put-back.component.ts', { text: string; screen: TakerId; origin?: OriginInput }>;
  /** Over every screen. Placed by the shell. */
  stuckBar: SharedPart<'swan-stuck-bar', 'StuckBarComponent', 'desk/stuck-bar.component.ts', Record<never, never>>;

  // past/ (group 4f), placed by every taker
  pastButton: SharedPart<'swan-past-button', 'PastButtonComponent', 'past/past-button.component.ts', { screen: TakerId | 'arena' | 'library' }>;
  pastStrip: SharedPart<'swan-past-strip', 'PastStripComponent', 'past/past-strip.component.ts', { screen: TakerId | 'arena' }>;
  /** The list alone, for "Compare With…", to pick the second attempt. */
  pastList: SharedPart<'swan-past-list', 'PastListComponent', 'past/past-list.component.ts', { /** left out of the list */ besides?: string }, { picked: PastAttempt }>;
  /** For one attempt or one field of it, on Results and Attempts. */
  pastSendMenu: SharedPart<'swan-past-send-menu', 'PastSendMenuComponent', 'past/past-send-menu.component.ts', { attempt: PastAttempt; field?: NamedText }>;

  // results/ and tries/ and sites/ and arena/ (group 4b)
  brief: SharedPart<'swan-arena-brief', 'ArenaBriefComponent', 'arena/arena-brief.component.ts', { tab: SwanTabId }>;
  attempts: SharedPart<'swan-arena-attempts', 'ArenaAttemptsComponent', 'arena/arena-attempts.component.ts', { tab: SwanTabId }>;
  runTable: SharedPart<'swan-run-table', 'RunTableComponent', 'results/run-table.component.ts', { runs: PastAttempt[]; selected: string | null; /** true */ showsScenario?: boolean; /** By attempt: how many went out with it. */ together?: ReadonlyMap<string, number> }, { selectedChange: string }>;
  runDetail: SharedPart<'swan-run-detail', 'RunDetailComponent', 'results/run-detail.component.ts', { summary: RunSummary | null; detail: RunDetail | null; challenge: string }>;
  tryBar: SharedPart<'swan-try-bar', 'TryBarComponent', 'tries/try-bar.component.ts', { tab: SwanTabId }>;
  /** The line under Write. */
  siteBar: SharedPart<'swan-site-bar', 'SiteBarComponent', 'sites/site-bar.component.ts', { tab: SwanTabId }>;
  /** Placed by the Library for an item of the kind site. */
  siteEditor: SharedPart<'swan-site-editor', 'SiteEditorComponent', 'sites/site-editor.component.ts', { site: LibraryId }>;

  // arena/ (group 4a), placed by Chat
  /** The live picture of a tab's page, with the button that brings Chrome forward. */
  arenaPage: SharedPart<'swan-arena-page', 'ArenaPageComponent', 'arena/arena-page.component.ts', { tab: SwanTabId }>;
  /** What the tab has to say. `attempts`: Show Attempts was pressed. */
  arenaNotices: SharedPart<'swan-arena-notices', 'ArenaNoticesComponent', 'arena/arena-notices.component.ts', { tab: SwanTabId }, { attempts: void }>;
  /** Typed texts that something else wrote over. */
  replacedBar: SharedPart<'swan-replaced-bar', 'ReplacedBarComponent', 'arena/replaced-bar.component.ts', { tab: SwanTabId }>;

  // markers/ (group 4e), placed by Arena and Chat
  markerColumn: SharedPart<'swan-marker-column', 'MarkerColumnComponent', 'markers/marker-column.component.ts', { screen: 'arena' | 'chat' }>;
  markerToggle: SharedPart<'swan-marker-toggle', 'MarkerToggleComponent', 'markers/marker-toggle.component.ts', Record<never, never>>;

  // chat/ and models/ (group 4g), placed by the shell's sidebar and by the Arena
  chatRows: SharedPart<'swan-chat-rows', 'ChatRowsComponent', 'chat/chat-rows.component.ts', { /** 124 or less: icons only */ narrow: boolean }>;
  modelCard: SharedPart<'swan-model-card', 'ModelCardComponent', 'models/model-card.component.ts', { narrow: boolean }>;
  /** Main, fallback and translator menus, also in Set Up and Scripts. */
  roleMenu: SharedPart<'swan-role-menu', 'RoleMenuComponent', 'models/role-menu.component.ts', { role: 'main' | 'fallback' | 'translator' }>;
  arenaDrawer: SharedPart<'swan-arena-drawer', 'ArenaDrawerComponent', 'chat/arena-drawer.component.ts', { tab: SwanTabId }>;
}

// ── The root ──

/** The start of both windows. */
export interface RootFiles {
  /** Exports `startSwan(which: 'layout' | 'compare'): Promise<void>`, the only thing main.ts imports, with a dynamic import. It puts
   *  the root's own element in place of <app-root>, because index.html has only that one, and starts the root. */
  start: 'swan/shell/start.ts';
  /** Exports `SwanRoot`, selector "swan-root", class "swan-root" on its host. */
  root: 'swan/shell/swan-root.component.ts';
  /** Exports `swanConfig: ApplicationConfig`: HttpClient with backendAuth, the tokens. No router: the Desk says which screen shows. */
  config: 'swan/shell/swan.config.ts';
  /** Exports `CompareRoot`, selector "swan-compare-root", class "swan-root" on its host, and `compareConfig: ApplicationConfig`, without
   *  HttpClient and tokens. Uses window.mrgooseSwanCompare, `kit/`, `core/` and nothing else of this layout, so that two pages never
   *  write the same document. */
  compare: 'swan/compare/compare-root.component.ts';
}
