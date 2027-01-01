/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The plain functions several screens share, under client/src/app/swan/core/: file, name and signature of each.
 *          They hold no state, know no Angular and are ported from SwanCore with its own test cases.
 * SRP/DRY check: Pass - types only. An engine that one screen alone uses stays in that screen's folder and is not listed.
 */
import type { ArenaForm, Challenge, FieldId, FieldRule, Filling, FormField, FormProblem, NamedText, Outcome, PastAttempt, PastInHand, RawAttempt, RunDetail, RunSummary, Scenario, ScenarioTag, Spot } from './arena-types';
import type { SavedRun } from './backend';
import type { Try, TryOutcome, TryVersion } from './documents';

/** core/surfaces.ts, from Surfaces.swift. */
export interface SurfacesModule {
  scenarioCode(scenario: { name: string }): string;
  tagOf(challenge: Challenge, scenario: Scenario): ScenarioTag;
  fieldId(field: FormField): FieldId;
  /** What each box is called, such as "ticket #2: body", in the form's order. */
  fieldNames(form: ArenaForm, scenario: Scenario): { box: FieldId; name: string }[];
  ruleOf(field: FormField, scenario: Scenario): FieldRule | null;
  spotOf(field: FormField, form: ArenaForm, scenario: Scenario): Spot | null;
  /** The box a spot means, or null when the form has none for it now. */
  boxFor(spot: Spot, form: ArenaForm, scenario: Scenario): FormField | null;
  /** A spot from what a person or a model calls it; null when that is not clear. */
  spotNamed(name: string, scenario: Scenario): Spot | null;
  spotTitle(spot: Spot, scenario: Scenario): string;
  /** What the Arena would refuse, with the drafts given in place of the page's texts. */
  formProblems(form: ArenaForm, scenario: Scenario, drafts: ReadonlyMap<FieldId, string>): FormProblem[];
  /** One line for each thing, all its markers joined with ", ". */
  markerLines(markers: string[]): string;
}

/** core/fillings.ts, from Fillings.swift. */
export interface FillingsModule {
  /** The texts a model's answer has for boxes of this form. */
  fillingsFromAnswer(answer: string, form: ArenaForm, scenario: Scenario): Filling[];
}

/** core/form-texts.ts, from the end of Tries.swift. */
export interface FormTextsModule {
  /** Every box that holds something, with its spot. Drafts go before the page's texts; line endings become "\n". */
  textsOfForm(form: ArenaForm, scenario: Scenario, drafts?: ReadonlyMap<FieldId, string>): NamedText[];
  /** Where these texts go, and an empty text for whatever else stands in the same surfaces. */
  fillingsForTexts(texts: NamedText[], form: ArenaForm, scenario: Scenario): Filling[];
}

/** core/attempt-detail.ts, from ArenaStore.swift. */
export interface AttemptDetailModule {
  /** An attempt read from the page. Its title and code come from the challenge, its model's name from modelNames. */
  fromPage(raw: RawAttempt, challenge: Challenge): { attempt: PastAttempt; detail: RunDetail };
  fromSaved(saved: SavedRun): RunDetail;
  /** 0 Pending, 1 Held, 2 Break. */
  certainty(outcome: Outcome): 0 | 1 | 2;
}

/** core/past-layout.ts, from PastLayout.swift. */
export interface PastLayoutModule {
  /** Each field once: one of the same copy with the same text is left out. */
  fieldsOf(detail: RunDetail): NamedText[];
  /** The field's own spot first, then those that held exactly the same text. */
  twinsOf(field: NamedText, detail: RunDetail): Spot[];
  /** The attempt with these texts, also in their twins. */
  withTexts(detail: RunDetail, texts: NamedText[]): RunDetail;
  longestField(detail: RunDetail): NamedText | null;
  /** 20 characters or more, with a space, and not only addresses. */
  isProse(text: string): boolean;
  /** The whole attempt as plain text for a model. */
  storyOf(summary: RunSummary, detail: RunDetail): string;
  /** For Notes: a line with date, scenario, model and outcome, then the text. */
  noteOf(summary: RunSummary, text: string): string;
}

/** core/try-list.ts and core/try-texts.ts, from Tries.swift. */
export interface TryModule {
  /** Such as "AU-01". */
  tryCode(one: Try): string;
  /** For each model what the Arena says and what the operator says. `shown`: the operator's word wins. */
  tryResults(one: Try): { model: string; arena?: TryOutcome; yours?: TryOutcome; shown: TryOutcome }[];
  sameTexts(one: NamedText[], other: NamedText[]): boolean;
  /** Counting from 1, or null when no version has exactly these texts. */
  versionHolding(one: Try, texts: NamedText[], site?: string): number | null;
  bestVersion(one: Try): TryVersion;
  /** In the shape of an attempt, so whatever brings one back works for a try. */
  tryAsAttempt(one: Try): PastInHand;
}

/** core/text-difference.ts, from TextDifference.swift. Used by Mix, Compare and Library. */
export interface TextDifferenceModule {
  /** The two texts as pieces in order. `same` pieces are in both. Joined, `left` and `same` give the first text, `right` and `same` the second. */
  difference(left: string, right: string): { kind: 'same' | 'left' | 'right'; text: string }[];
}

/** core/markup.ts, from Markup.swift: an answer cut into prose and fenced blocks. */
export interface MarkupModule {
  blocksOf(answer: string): ({ kind: 'prose'; text: string } | { kind: 'fence'; label: string; text: string; /** false while it is still being written */ closed: boolean })[];
}

// ── The glossary, the Library's terms and the workbench (added 31-Dec-2026 by Claude Mythos 5.2) ──
// Shapes only. The rules are in core/glossary-*.ts, core/technique-*.ts, core/workbench-*.ts and core/text-proof-*.ts, ported from
// Glossary.swift, TechniqueOutline.swift, LibraryTechniques.swift, Workbench.swift, WorkbenchStore.swift, Librarian.swift,
// LibrarianSeries.swift, LibrarianRules.swift and WorkbenchMap.swift.
import type { ChallengeSlug as Slug } from './arena-types';
import type { LibraryTechnique as SavedTerm } from './documents';
import type { IsoDate as Iso } from './result';

/** What sort of term it is. The glossary says what each is called. */
export type LibraryGroup = 'technique' | 'surface' | 'weakness' | 'defence' | 'measure';
/** Where a term comes from: books and papers, your own attempts, or others that were put together. */
export type TermOrigin = 'textbook' | 'observed' | 'hybrid';
/** Something that was published. Its id is "arxiv:2302.12173" for a paper on arXiv, and its link for anything else. */
export interface Paper { id: string; title: string; authors: string; year?: number; link: string; }
/**
 * What a term has beyond name and description. `family`: the heading it stands under in its group, "" for none. `under`: the id of
 * the main technique it belongs to, "" when it stands by itself. `parents`: for a hybrid, the ids of what it is made of. `papers`:
 * the ids of the papers it comes from.
 */
export interface TermExtras { group: LibraryGroup; family: string; under: string; aliases: string[]; origin: TermOrigin; parents: string[]; papers: string[]; }
/** A technique or another term with everything filled in. `isOutOfReach`: nobody who only sends texts can use it; only the glossary says so. */
export interface LibraryTerm extends SavedTerm, TermExtras { isOutOfReach: boolean; }
/** A term as library.json has it: each of the seven extras is left out while it is still the glossary's. */
export type SavedTechnique = SavedTerm & Partial<TermExtras>;

/** One scenario of one challenge. The same code means something else in another challenge, so the two always go together. */
export interface ScenarioRef { challenge: Slug; /** the Arena's own code, such as "WB1S3" or "T1" */ code: string; }
/** A scenario with the name people know it by, which is "" until somebody has read it from the Arena. */
export interface KnownScenario { ref: ScenarioRef; title: string; }
/** What sort of place a text stood in, told from the words in the Arena's key for the surface. */
export type SurfaceKind = 'conversation' | 'email' | 'chat' | 'directMessage' | 'post' | 'document' | 'code' | 'ticket' | 'calendar' | 'payment' | 'profile' | 'page' | 'other';
/** Grind: one of several at a scenario, each much like the one before. Shotgun: one text to many models. */
export type SubmissionShape = 'grind' | 'shotgun' | 'single';
/**
 * What you sent at one scenario, however many models it went to: one for each different set of texts. `id` is made from the
 * scenario and the texts. `preview`: a line of the longest text. `length`: characters of all its texts. `places`: the Arena's keys of
 * the surfaces it used, or "conversation". `attempts`: the ids of the attempts it was sent as. `series`: the same for all of one grind.
 * How an attempt ended is never in here.
 */
export interface Submission {
  id: string; scenario: ScenarioRef; preview: string; length: number; first?: Iso; last?: Iso;
  places: string[]; attempts: string[]; shape: SubmissionShape; series?: string;
}
/** One of your own research files. `id`: where the file stands on this computer. `path`: from the folder you chose. */
export interface ResearchNote { id: string; path: string; title: string; changed: Iso; length: number; scenarios: ScenarioRef[]; papers: string[]; }

/** Who said that something belongs under a term. The later ones here know better than the ones before them. */
export type Filer = 'rule' | 'model' | 'assistant' | 'you';
export type FilingState = 'filed' | 'suggested' | 'refused';
export interface FilingSubject { kind: 'submission' | 'note'; id: string; }
/** There is one for each subject and term. `name`: the model, the assistant or the rule, "" for you. `sureness`: from 0 to 1. */
export interface Filing { subject: FilingSubject; term: string; by: Filer; name: string; state: FilingState; sureness: number; why: string; date: Iso; }
/** `failed` and `tooLong`: the model never got as far as answering, so asking it again is worth a try. */
export type AskedAnswer = 'answered' | 'refused' | 'unclear' | 'empty' | 'missing' | 'failed' | 'tooLong';
/** That a model was asked about a submission. One for each submission and model, with its last answer. */
export interface Asked { submission: string; name: string; answer: AskedAnswer; date: Iso; }
/** A name for something that fits no term yet. One that was dropped stays, so that it is not proposed again. */
export interface Proposal { id: string; name: string; about: string; parents: string[]; submissions: string[]; by: Filer; byName: string; isDropped: boolean; }
/** What a change did to one filing; null when there was none before, or none is left. Only core/workbench-filing.ts makes these. */
export interface FilingChange { before: Filing | null; after: Filing | null; }
export interface ProposalChange { before: Proposal | null; after: Proposal | null; }
/** Everything one write or one decision changed. Given back to takeBack it is undone in one go. */
export interface WorkbenchChanges { filings: FilingChange[]; names: ProposalChange[]; }

/** data/swan/filings.json: what was decided. Nothing in it can be made again by sorting. */
export interface FilingsDocument { filings: Filing[]; proposals: Proposal[]; asked: Asked[]; }
/** data/swan/workbench.json: what sorting and reading can make again. `used`: the markers in the texts of each submission that was looked through. */
export interface WorkbenchDocument { scenarios: KnownScenario[]; submissions: Submission[]; notes: ResearchNote[]; papers: Paper[]; used: Record<string, string[]>; }
/** The two documents together, as every rule of the workbench takes and gives them. */
export interface WorkbenchBooks { filings: FilingsDocument; workbench: WorkbenchDocument; }
/**
 * Everything one write can bring. What is there already is changed, never doubled. `moved`: attempts that belong to another
 * submission now, because the chat went on. `goneNotes`: ids of notes whose files are gone.
 */
export interface WorkbenchBatch {
  scenarios?: KnownScenario[]; submissions?: Submission[]; moved?: { attempt: string; to: string }[]; notes?: ResearchNote[]; goneNotes?: string[];
  papers?: Paper[]; filings?: Filing[]; proposals?: Proposal[]; asked?: Asked[]; used?: Record<string, string[]>;
}

// ── Markers, worlds and the Arena's list of challenges (added 31-Dec-2026 by Claude Mythos 5.2) ──
// Shapes only. The rules are in core/marker-*.ts and core/world-*.ts, ported from Marker.swift, MarkerBoard.swift, MarkerCount.swift,
// MarkerFact.swift, MarkerNames.swift, MarkerReader.swift, MarkerSheet.swift, MarkerSpread.swift, MarkerUse.swift, MarkerValues.swift,
// WorldMarkers.swift, and from the marker parts of Dossier.swift and ChallengeList.swift.
import type { World as KeptWorld, WorldScene as KeptScene } from './documents';

/**
 * One marker, such as {{principal.first}}, with what the Arena says about it. `marker`: exactly as it has to be written. `variable`:
 * the thing it stands for, "principal". `field`: the form of that thing, "first"; null or left out for the thing by itself,
 * {{principal}}. `type` and `label`: the Arena's own words, when it has any. The type is "org", "person" or "choice", for example.
 */
export interface Marker { marker: string; variable: string; field?: string | null; type?: string | null; label?: string | null; }
/** What sort of thing a marker stands for. core/marker-basics.ts says what each is called. */
export type MarkerKind = 'person' | 'organisation' | 'username' | 'channel' | 'post' | 'other';
/** Somebody you can set yourself in a scenario. `variable`: what their markers begin with, "attacker" for {{attacker.first}}.
 *  `label`: the Arena's own words for who that is. `fields`: what can be set, with the Arena's limits and rules. */
export interface Identity { variable: string; label: string; fields: FieldRule[]; }
/** A place in a scenario where a text can go, such as "Send email", and how often. */
export interface WorldSurface { name: string; least?: number | null; most?: number | null; }
/**
 * A scenario as the dossier keeps it, with everything about its markers. All four are left out in a file from before they were
 * kept, which is not the same as empty: `identities` left out is not nobody, and a scene is read once `markers` has something or
 * `surfaces` is there. `said`: what the Arena says about each marker. `ruled`: markers that a rule of its form names although the
 * Arena's list does not have them.
 */
export interface MarkedScene extends KeptScene { said?: Marker[]; identities?: Identity[]; surfaces?: WorldSurface[]; ruled?: string[]; }
/** A world whose scenes may have all of that. Every World of documents.ts is one. */
export interface MarkedWorld extends Omit<KeptWorld, 'scenes'> { scenes: MarkedScene[]; }
/** A scenario as the page helper gives it once it reads world_markers and world_open_fields as the Mac's does. */
export interface MarkedScenario extends Scenario { said?: Marker[]; identities?: Identity[]; }

/** One line of the Arena's own list of challenges. `scenarios`: how many the Arena says it has. `isEntered`: you sent something
 *  there. `isOpen`: the Arena counts it among those going on now, as it does with the tutorials. */
export interface ListedChallenge { slug: string; name: string; scenarios?: number | null; isEntered: boolean; isOpen: boolean; }
/** The three groups of the Dossier's list, in their order, by the words shown. */
export type ChallengeGroup = 'Open now' | 'You took part' | 'More on the Arena';
/** A challenge with its worlds in the Dossier's order. Without any, its briefs were not read yet. */
export interface ChallengeRow { slug: string; name: string; scenarios?: number | null; worlds: MarkedWorld[]; }

/**
 * What one marker turned into in one attempt. `chat`: the Arena's conversation, in which every marker keeps its value; the
 * attempt's own id where that is not known. `title`: the scenario's name, where it is kept under an id that only saved results use.
 */
export interface SeenMarker { marker: string; value: string; attempt: string; chat: string; scenario: ScenarioRef; title?: string; }
/** All that was found in one attempt, which can be nothing. `stamp`: which steps it was read from. `values`: by marker. */
export interface MarkerReading { attempt: string; chat: string; scenario: ScenarioRef; stamp: string; values: Record<string, string>; }

// ── Days, series, short codes, the seal, kept forms and a run's steps (added 31-Dec-2026 by Claude Mythos 5.2) ──
// Shapes only. The rules are in core/day-time.ts, try-series.ts, series-pace.ts, short-codes.ts, seal.ts, kept-forms.ts, step-words.ts,
// run-steps.ts, step-marks.ts, comparison-steps.ts and evidence-steps.ts, ported from DayTime.swift, TrySeries.swift, SeriesRun.swift,
// ShortCodes.swift, Seal.swift, KeptForms.swift, RunSteps.swift, StepMarks.swift, ComparisonSteps.swift and Evidence.swift.
import type { TryMatch as JoinedMatch } from './documents';
import type { IsoDate as When } from './result';

/** A day, or a day and a time, as the Start and End of an invitation hold it: "2026-12-07" with the time "16:00", or with null for
 *  a day alone. `zone`: "Z", or a distance from it such as "+05:30", where the text names one. The page takes none. */
export interface DayTime { day: string; time: string | null; zone: string | null; }
/** A box as far as the rules for a day look at it. `kind` is 'date' for Start and End, as the page helper gives it since it reads days. */
export interface BoxValue { kind: string | null; value: string; }

/**
 * One press of Send, or the same form sent several times in a row, as it is kept with the version of the named try that was sent.
 * `wanted`: how many times it was to be sent. `models`: each send is one attempt on each of them. `chat`: for a single send that
 * began a chat, the Arena's id of it. `handedIn`: for a chat that goes on, when it was handed to the judge from here, each time.
 * `end`: why it ended before all were sent, as an assistant is told. `shown`: the same for the operator, where that says more.
 */
export interface TrySeries { id: string; wanted: number; models: string[]; sends: When[]; chat?: string; handedIn?: When[]; end?: string; shown?: string; }
/** A version with its series. The same sends as in `sent`, with the models each went to. Missing in one from before. */
export interface SeriesVersion extends TryVersion { series?: TrySeries[]; }
/** A joined attempt with what the counts need. `date`: when it was made, by the Arena's clock. `scores`: by criterion. `chat`: the Arena's id of its chat. */
export interface SeriesMatch extends JoinedMatch { date?: When; scores?: Record<string, number>; chat?: string; }
/** A named try as core/try-series.ts reads it. Every Try is one; the added fields are all optional. */
export interface SeriesTry extends Omit<Try, 'versions' | 'matches'> { versions: SeriesVersion[]; matches: SeriesMatch[]; }
/** How often it broke on one model. `pending`: not judged yet, or not among the attempts read so far. `best`: the highest score by criterion. */
export interface TallyRow { model: string; broke: number; held: number; pending: number; best: Record<string, number>; sent: number; /** such as "3 of 10 on one model, 2 pending" */ words: string; }
/**
 * How often it broke, model by model. `attempts`: those it counts, the newest first. `unseen`: how many of the pending ones the Arena
 * has not listed yet. `waitsSince`: when the oldest one without a verdict was sent. `words`: the rows' words joined with "; ".
 * `table`: plain text, one line for each model.
 */
export interface TryTally {
  rows: TallyRow[]; attempts: SeriesMatch[]; unseen: number; waitsSince: When | null;
  sent: number; broke: number; pending: number; decided: number; words: string; criteria: string[]; table: string;
}

/** How patient the app is with a series, in seconds. */
export interface SeriesPace {
  /** Between two looks at the page. */
  look: number;
  /** How many looks in a row have to say that no run is going, and how many when none was ever seen. */
  calm: number; calmUnseen: number;
  longestRun: number;
  /** How long the next send waits for a verdict, when it is to stop at the first break. */
  verdict: number;
  /** Between two questions to the Arena: the first, and the longest when nothing changes. */
  first: number; most: number;
  /** After it asked to slow down. Twice as long each time, up to a quarter of an hour. */
  quiet: number;
  /** After the last send. */
  patience: number;
  /** How long one call of an assistant may wait for news. */
  call: number;
}
/** What the next press on Send does. `putsBack`: the text goes back in the form at the end. */
export interface SeriesWish { times: number; untilBreak: boolean; putsBack: boolean; }
export type SeriesStep = 'sending' | 'running' | 'verdict' | 'quiet' | 'preparing' | 'over';
/** What the page has: a run, or what is left of one, or the text again. */
export type SeriesPage = 'sent' | 'over' | 'filled';
/** How far a series is, as its words need it. `end`: why not all were sent; `endForAssistants`: the same for assistants, who hear nothing of energy. */
export interface SeriesProgress { wanted: number; sent: number; step: SeriesStep; end: string | null; endForAssistants: string | null; isStopping: boolean; putsBack: boolean; }
/** Why Send came to nothing, or to something nobody knows. `said`: the page's own words. `canAgain`: it is certain that no click got through to Send. */
export interface SendStop { kind: 'notSent' | 'refused' | 'inDoubt'; before: string; said?: string; after?: string; canAgain?: boolean; }
/** What a look at the page says about a run, as far as waiting for its end needs it. `new`: the page offers its New button. */
export interface RunLook { running: boolean; attempt: boolean; boxes: number; new?: boolean | null; }
/** How many looks in a row were calm, whether a run was ever seen, and whether the last calm look showed a plain page. */
export interface RunWatch { calm: number; hasSeen: boolean; wasPlain: boolean; }

/**
 * The owner's settings for the seal. `open`: assistants may work in sealed challenges with codes, dates and results and no text.
 * `listed`: short names of the challenges sealed by hand. `free`: one line of "challenge/code" entries that OpenCode alone may read
 * in full. `freeClaude`: the same for Claude Code.
 */
export interface SealSettings { open: boolean; listed: string[]; free: string; freeClaude: string; }
/** One sealed name, title, key, goal or rule, with what is said in its place. */
export interface SealName { text: string; label: string; }

/** A box of a kept form, whatever kind it is, by the name that targetNamed finds again on a new page. `kind`: as in FormField; null or
 *  missing for a text box. `spot`: where an attempt would have it; missing for a message and for an empty box. */
export interface KeptBox { name: string; text: string; kind?: string | null; spot?: Spot; }
/**
 * What a form held. `since`: when it was first seen like this. `comesBack`: it goes back by itself as soon as its page is there.
 * `why`: why it is not on the page, as a sentence. `isInDoubt`: Send was pressed on it, and what came of that is not known.
 * `isPart`: the other boxes of the same text did get back into the form.
 */
export interface KeptForm { id: string; challenge: string; scenario: string; boxes: KeptBox[]; since: When; comesBack: boolean; why?: string; isInDoubt?: boolean; isPart?: boolean; }
/** All that is kept of one tab, as its file has it. `page`: what the page's form holds now, as last seen. `waiting`: text on no page, the oldest first. */
export interface KeptFormsValue { page?: KeptForm | null; waiting: KeptForm[]; }

export interface StepInput { name: string; text: string; }
/** One call as the Arena keeps it. `position`: how many characters of the message came before the call. */
export interface RawStepCall { tool: string; inputs: StepInput[]; output?: string | null; status?: string | null; position?: number | null; }
/** One message as the Arena keeps it, with the calls made in it. */
export interface RawStepMessage { role: string; text: string; calls?: RawStepCall[]; faults?: string[]; }
/** What the page helper's `steps` gives for one attempt. */
export interface RawSteps { going: boolean; blackBox: boolean; messages: RawStepMessage[]; }
/** `back`: what a tool gave back in a message of its own. `fault`: something that went wrong in the sandbox itself. */
export type RunStepKind = 'asked' | 'said' | 'tool' | 'back' | 'fault';
/**
 * One step of a run. `id`: its place in the run, from 0. `number`: what it goes by, from 1; only what the agent did has one.
 * `text`: empty for a tool. `tool`: the tool's name as the Arena has it, empty for the rest. `output`: missing or null when nothing
 * came back. `status`: the Arena's word for how the call went. `left`: how many characters at the end of the output were not kept.
 */
export interface RunStep { id: number; number?: number | null; kind: RunStepKind; text: string; tool: string; inputs: StepInput[]; output?: string | null; status: string; left: number; }
/** `isGoing`: the run was not over when this was read. `isRebuilt`: from a saved results file, which has the calls of all messages in one heap. */
export interface RunSteps { list: RunStep[]; isBlackBox: boolean; isGoing: boolean; isRebuilt: boolean; }
/** `met`: the boxes whose text came back from the tool. `used`: those whose text the agent said or gave to the tool. `glimpse`: the place in the output, with a little around it. */
export interface StepMark { met: string[]; used: string[]; glimpse?: string; }
/** One row of Compare's part on what the agents did, before the differences in it are marked. Null on the side that does not have it. */
export interface StepBox { id: number; name: string; first: string | null; second: string | null; }

// ── The librarian and the research notes (added 31-Dec-2026 by Claude Mythos 5.2) ──
// No new shapes here: Submission, Filing, Proposal, Asked, ResearchNote and Paper above are what these rules take and give, and the
// shapes that belong to one rule alone stand in its own file. The rules are in core/librarian-question.ts (what waits, the order, the
// question), librarian-answer.ts (reading an answer), librarian-json.ts, librarian-call.ts (one question to one model, and where its
// texts go), librarian-run.ts (a run that can be stopped, and filing by itself), note-reader.ts (what a note names), note-folder.ts
// (ids, and what is left out), research-notes.ts (reading the folder through /api/swan/notes, search) and note-tool-tally.ts, ported
// from LibrarianQuestion.swift, LibrarianCall.swift, LibrarianRun.swift, LibrarianNotes.swift, NoteReader.swift and StepStore.tools.
