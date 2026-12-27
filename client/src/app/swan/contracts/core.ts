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
