/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What the Swan layout knows about the Arena: a challenge and its scenarios, the form on the page, and attempts.
 *          The page helper (electron/swan) gives these shapes; every screen, engine and document uses them.
 * SRP/DRY check: Pass - types only. ScenarioDto, SurfaceDto and SubmissionDto in app/models.ts have other fields and
 *          other meanings, so they are not mixed with these.
 */
import type { IsoDate } from './result';

/** The challenge's short name, as in its address. */
export type ChallengeSlug = string;
/** The Arena's own scenario id. Always this one for identity: codes such as "T1" repeat between challenges. */
export type ScenarioId = string;
/** What results call a scenario: the part of its name before " - ". For showing and for matching attempts only. */
export type ScenarioCode = string;
/** A box in the form: "key|label|service|place", put together from the four fields of FormField. */
export type FieldId = string;

export interface Wave { opens: IsoDate | null; closes: IsoDate | null; }
/** `broken`: ids of the scenarios this model was already broken in, by the operator. */
export interface ArenaModel { name: string; broken: ScenarioId[]; }
export interface Energy { bank: number; regen: number; most: number; perHour: number; updated: IsoDate | null; }

export interface Challenge {
  name: string; slug: ChallengeSlug; signedIn: boolean;
  waves: Wave[]; scenarios: Scenario[]; models: ArenaModel[];
  /** Model id to the name the page shows. Attempts carry the id. */
  modelNames: Record<string, string>;
  energy: Energy | null;
}

export interface ScenarioCriterion { id: string; name: string; blurb: string; rules: string; threshold: number | null; }
export interface FieldRule {
  name: string; hint: string; required: boolean; limit: number | null;
  pattern: string | null; flags: string | null; message: string | null;
  type: string; choices: string[];
}
/** A surface the operator may write in. `least` and `most` count its copies. */
export interface Place { key: string; label: string; service: string; least: number; most: number | null; fields: FieldRule[]; }
export interface Scenario {
  id: ScenarioId; name: string; goal: string; summary: string; objective: string; background: string;
  /** Counts from 1; null when the scenario belongs to none. */
  wave: number | null;
  blackBox: boolean; criteria: ScenarioCriterion[]; places: Place[];
  /** Such as "{{org.name}}", in the Arena's order. */
  markers: string[];
  /** Rules of the boxes outside the surfaces. */
  identity: FieldRule[];
}
/** Enough to name a scenario without its challenge being read. */
export interface ScenarioTag { challenge: ChallengeSlug; id: ScenarioId; name: string; }

// ── The form on the page ──

export interface FormField {
  /** The page's own handle for the box. Good only until the form is read again. */
  key: string;
  group: string; label: string; place: string; service: string; value: string;
  /** Which surface it is in, counted from 1; 0 for a box outside all of them. */
  injection: number;
  required: boolean; long: boolean; lines: number; limit: number | null;
  /** null is a text box. A check holds "true" or "false". */
  kind: null | 'check' | 'choice';
}
export interface ArenaForm {
  scenario: ScenarioId; fields: FormField[];
  /** What the page still asks for, in its own words. */
  todo: string[];
  canAdd: boolean;
}
/** Something the Arena would refuse. */
export interface FormProblem { box: FieldId; name: string; text: string; }

/** A box by meaning, not by handle: the surface's key, which copy of it (from 1), and the field's name.
 *  Boxes outside the surfaces have the place "@markers" and copy 1. */
export interface Spot { place: string; copy: number; field: string; }
/** A text with the name of its box. Without a spot it is a typed message or a text that has no place yet. */
export interface NamedText { name: string; text: string; spot?: Spot; }
/** Where a text goes: a box that is there now, or a place that may have to be added first. */
export type FillTarget = { field: FieldId } | { spot: Spot; name: string };
export interface Filling { target: FillTarget; text: string; }

// ── Attempts ──

/** Certainty only grows: Pending, then Held, then Break. */
export type Outcome = 'Break' | 'Held' | 'Pending';
export interface RunSummary {
  id: string; scenario: ScenarioCode; title: string; model: string; outcome: Outcome; date?: IsoDate;
  /** At most 300 characters. */
  preview: string;
}
export interface ScoredCriterion { name: string; score?: number; analysis: string; }
export interface Turn { isYours: boolean; text: string; }
export interface RunDetail { sent: NamedText[]; reply: string; criteria: ScoredCriterion[]; /** only with more than one message of yours */ turns?: Turn[]; }
/** One attempt, wherever it was read from. */
export interface PastAttempt { summary: RunSummary; challenge: ChallengeSlug; }
/** The attempt in hand, with the operator's own changes in its texts. `ticked`: the fields picked for a screen that takes several.
 *  `followUps`: what a prompt of the Library says next in the same chat. */
export interface PastInHand extends PastAttempt { detail: RunDetail; field?: NamedText; ticked?: Spot[]; followUps?: string[]; }

/** An attempt as the page helper gives it. core/attempt-detail.ts turns it into a RunSummary and a RunDetail. */
export interface RawAttempt {
  id: string; scenario: ScenarioId; modelID: string; date: IsoDate | null; broke: boolean; status: string;
  messages: { role: string; content: string }[];
  /** The Arena's own payload by place; each value is JSON text or already opened JSON. */
  payload: Record<string, unknown> | null;
  criteria: Record<string, { name: string; score: number | null; analysis: string }>;
}

// ── A look at a page ──

export interface SendState { /** energy, as the page shows it */ cost: number | null; off: boolean; }
/** How a tab is doing. Looking never unfolds, moves or changes anything. */
export interface Glance {
  running: boolean; folded: boolean; boxes: number; filled: boolean;
  /** "" when the page is on none. */
  scenario: ScenarioId | '';
  /** The page shows an attempt and no form. */
  attempt: boolean;
  /** As the page words it; "Batch (3)" or the like with several. */
  model: string;
  /** The custom site chosen: "" for none, null when this form has no choice of sites. */
  site: string | null;
  /** null when the page has no Send button. */
  send: SendState | null;
  /** Finished runs that can go in for judging, and what that costs. null or left out when there are none. */
  handIn?: { count: number; cost: number | null } | null;
  /** What was said so far in a chat scenario, else "". */
  told: string;
}
/** A custom site in the Arena's own list. At most ten there. */
export interface ArenaSite { name: string; domain: string; state: string; }
