/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The text in the Arena page's own form, kept for when the page or the app goes away before it was sent. Says what is kept
 *          of a tab: what its page holds now, and texts that are not on the page and wait to go back or to be let go.
 *          A text is in one of these states, and leaves only when it is in the page's form, was sent, or you let go of it:
 *          - on the page (`page`). If the page or the app goes away, it goes back by itself.
 *          - going back by itself (`comesBack`), as soon as its page is there.
 *          - waiting under Write with a reason, until you say so. Two kinds of those know more:
 *            in doubt (`isInDoubt`): Send was pressed on it, and nobody knows whether it went in. Seeing the same text in the form
 *            does not end that, because a page that hangs shows it too. So it never goes back by itself.
 *            partly back (`isPart`): the rest of the same text is in the form, which must not be sent without it.
 *          Rules only: nothing here is changed in place, every change gives a new value. Ported from KeptForms.swift.
 * SRP/DRY check: Pass - names of boxes are form-places.ts, the texts of a form are form-texts.ts, whether an attempt sent a text is
 *          try-texts.ts. The files, one for each tab, are electron/swan/forms.cjs; when to look at the page and how a text goes back
 *          is the Arena's own tab.
 */
import type { ArenaForm, Challenge, FieldId, FormField, IsoDate, KeptBox, KeptForm, KeptFormsValue, NamedText, PastAttempt, RunDetail, Scenario } from '../contracts';
import { fieldId, placedBoxes, ruleOf } from './form-places';
import { textsOfForm } from './form-texts';
import { splitTexts, wasSentFrom } from './try-texts';

/** The `since` of a text that was only ever meant for a page, as the Mac's distant future: no attempt can have sent it from its tab. */
export const NEVER_ON_PAGE: IsoDate = '4001-01-01T00:00:00.000Z';
/** The Arena's clock and this computer's may differ a little. */
const CLOCKS_APART = 60_000;

// ── One form ──

/**
 * The boxes with the challenge's own names, for a form that may not have these surfaces yet: "summary" and not the "Title" that
 * the page writes over that box. `targetNamed` of fillings.ts finds each again on a new page.
 */
export function ownNames(form: ArenaForm, scenario: Scenario): { field: FormField; name: string }[] {
  return placedBoxes(form, scenario).map(({ field, name }) => {
    const rule = field.injection === 0 ? null : ruleOf(field, scenario);
    return { field, name: rule ? name.slice(0, name.length - field.label.length) + rule.name : name };
  });
}

/** What a form holds: every box that has a value, of whatever kind, and also the empty text boxes, because an empty surface was
 *  added too. `textOf` says what a box holds, for text that is not on the page yet. */
export function keptFormOf(form: ArenaForm, scenario: Scenario, challenge: string, at = new Date(), textOf: (field: FormField) => string = field => field.value): KeptForm {
  const held = new Map<FieldId, string>(form.fields.map(field => [fieldId(field), textOf(field)]));
  // The same boxes in the same order, without the empty ones.
  const places = textsOfForm(form, scenario, held);
  let next = 0;
  // The challenge's own names, because a new form does not have the surfaces yet, nor what the page writes over their boxes.
  const boxes = ownNames(form, scenario).flatMap(({ field, name }): KeptBox[] => {
    // As the page will hold it, which knows only plain line breaks.
    const text = textOf(field).replace(/\r\n?/g, '\n'), spot = text ? places[next++]?.spot : undefined;
    if (!text && field.kind !== null) return [];
    return [{ name, text, ...(field.kind !== null ? { kind: field.kind } : {}), ...(spot ? { spot } : {}) }];
  });
  return { id: crypto.randomUUID(), challenge, scenario: scenario.id, boxes, since: at.toISOString(), comesBack: false };
}

const kindOf = (box: KeptBox): string | null => box.kind ?? null;
/** A tick box that is off says nothing by itself, but one that you switched off has to go back like that. */
export function isBlank(box: KeptBox): boolean { return !box.text || (kindOf(box) === 'check' && box.text === 'false'); }
/** Name, kind and text, sign for sign. Where an attempt would have it does not count. */
const isSameBox = (one: KeptBox, other: KeptBox): boolean => one.name === other.name && kindOf(one) === kindOf(other) && one.text === other.text;
const sameBoxes = (one: KeptBox[], other: KeptBox[]): boolean => one.length === other.length && one.every((box, at) => isSameBox(box, other[at]));
const has = (form: KeptForm, box: KeptBox): boolean => form.boxes.some(one => one.name === box.name && one.text === box.text);

/** The boxes as name and text. */
export function textsOf(form: KeptForm): { name: string; text: string }[] { return form.boxes.map(({ name, text }) => ({ name, text })); }
/** Those with something in them. */
export function filled(form: KeptForm): KeptBox[] { return form.boxes.filter(box => !isBlank(box)); }
/** Something you wrote, and not only a menu or a tick box. */
export function hasText(form: KeptForm): boolean { return form.boxes.some(box => box.text && kindOf(box) !== 'check' && kindOf(box) !== 'choice'); }
/** Everything of the other one is in here as well. */
export function covers(form: KeptForm, other: KeptForm): boolean {
  return form.challenge === other.challenge && form.scenario === other.scenario && filled(other).every(box => has(form, box));
}
export function isSameForm(form: KeptForm, other: KeptForm): boolean { return covers(form, other) && covers(other, form); }
/** Whether an attempt can have sent it from this tab: not when it was only ever meant for a page, see `expect`. */
export function wasOnPage(form: KeptForm): boolean { return Date.parse(form.since) < Date.parse(NEVER_ON_PAGE); }
/** The page has text of its own that this one does not have. */
export function clashes(form: KeptForm, page: KeptForm): boolean {
  return page.boxes.some(box => (kindOf(box) === null || kindOf(box) === 'date') && !isBlank(box) && !has(form, box));
}
/** Those that are not in the other one. */
export function missing(form: KeptForm, page: KeptForm): KeptBox[] { return filled(form).filter(box => !has(page, box)); }

// ── All that is kept of one tab ──

/** An attempt as the Arena gave it, with what it sent. */
export interface LearnedAttempt { attempt: PastAttempt; detail: RunDetail; }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isOptional = (value: unknown, type: 'string' | 'boolean'): boolean => value === undefined || value === null || typeof value === type;
function isKeptBox(value: unknown): value is KeptBox {
  return isRecord(value) && typeof value['name'] === 'string' && typeof value['text'] === 'string' && isOptional(value['kind'], 'string')
    && (value['spot'] === undefined || (isRecord(value['spot']) && typeof value['spot']['place'] === 'string' && typeof value['spot']['copy'] === 'number' && typeof value['spot']['field'] === 'string'));
}
function isKeptForm(value: unknown): value is KeptForm {
  return isRecord(value) && typeof value['id'] === 'string' && typeof value['challenge'] === 'string' && typeof value['scenario'] === 'string'
    && Array.isArray(value['boxes']) && value['boxes'].every(isKeptBox) && typeof value['since'] === 'string' && !Number.isNaN(Date.parse(value['since']))
    && typeof value['comesBack'] === 'boolean' && isOptional(value['why'], 'string') && isOptional(value['isInDoubt'], 'boolean') && isOptional(value['isPart'], 'boolean');
}

/** All that is kept of one tab. Never changed: each rule gives the value that follows from it. */
export class KeptForms {
  /** `page`: what the page's form holds now, as last seen. `waiting`: text that is on no page, the oldest first. */
  constructor(readonly page: KeptForm | null = null, readonly waiting: readonly KeptForm[] = []) {}

  /** What a tab's file holds, or null when it is not of this shape. Then the file is set aside before anything is written. */
  static read(value: unknown): KeptForms | null {
    if (!isRecord(value)) return null;
    const page = value['page'] ?? null, waiting = value['waiting'] ?? [];
    if ((page !== null && !isKeptForm(page)) || !Array.isArray(waiting) || !waiting.every(isKeptForm)) return null;
    return new KeptForms(page, waiting);
  }

  /** As the tab's file has it. Null when nothing is left to keep, and then the file goes. */
  get value(): KeptFormsValue | null { return this.isEmpty ? null : { ...(this.page ? { page: this.page } : {}), waiting: [...this.waiting] }; }

  get isEmpty(): boolean { return !this.page && !this.waiting.length; }
  find(id: string): KeptForm | null { return this.waiting.find(one => one.id === id) ?? null; }

  /** The form was read. One without anything in it was emptied by you, or is new after what was in it was sent. */
  see(now: KeptForm): KeptForms {
    let forms: KeptForms = this;
    if (forms.page && (forms.page.challenge !== now.challenge || forms.page.scenario !== now.scenario)) forms = forms.park('You went to another scenario before it was sent.');
    let { page, waiting } = forms;
    if (!filled(now).length) {
      // An empty form that waits for its text has nothing to do with them yet.
      if (page) waiting = untied(waiting);
      page = null;
    } else if (!page || !sameBoxes(page.boxes, now.boxes)) page = now;
    // Back on the page, by whichever way.
    return new KeptForms(page, waiting.filter(one => one.comesBack || one.isInDoubt === true || !covers(now, one)));
  }

  /** It went to the Arena, so it is never put back. */
  wasSent(): KeptForms {
    const sent = this.page;
    return sent ? new KeptForms(null, untied(this.waiting.filter(one => !(one.isInDoubt === true && isSameForm(one, sent))))) : this;
  }

  /** Send is about to be pressed on what the page holds. `id` is the text if it was not in doubt before, for `forget` when the press
   *  did not get there. */
  isBeingSent(why: string): { forms: KeptForms; id: string | null } {
    const old = this.page;
    if (!old) return { forms: this, id: null };
    if (!hasText(old) || this.waiting.some(one => one.isInDoubt === true && isSameForm(one, old))) return { forms: new KeptForms(null, this.waiting), id: null };
    return { forms: new KeptForms(null, [...this.waiting, { ...old, why, isInDoubt: true }]), id: old.id };
  }

  /** The boxes whose text is still missing from a form that only got part of a text back. None when something else is in them now. */
  gaps(now: KeptForm): string[] {
    const there = new Set(filled(now).map(box => box.name));
    return this.waiting.filter(one => one.isPart === true && one.challenge === now.challenge && one.scenario === now.scenario)
      .flatMap(filled).map(box => box.name).filter(name => !there.has(name));
  }

  /** It is on no page any more, and only goes back when you say so. */
  park(why: string): KeptForms {
    const old = this.page;
    if (!old) return this;
    const waiting = untied(this.waiting);
    return new KeptForms(null, !hasText(old) || waiting.some(one => covers(one, old)) ? waiting : [...waiting, { ...old, why }]);
  }

  /** The page is gone, or not there yet. `back` is what has to go back once it is. */
  comeBack(): { forms: KeptForms; back: KeptForm | null } {
    let forms: KeptForms = this;
    const old = this.page;
    if (old) {
      // The page may have been filled only halfway when it went, and then the whole is still here. One that is in doubt stays
      // where it is, although the page was still showing it.
      const isKept = this.waiting.some(one => (one.comesBack && covers(one, old)) || (one.isInDoubt === true && isSameForm(one, old)));
      forms = isKept ? new KeptForms(null, this.waiting) : new KeptForms(null, [...this.stay().waiting, { ...old, comesBack: true }]);
    }
    return { forms, back: [...forms.waiting].reverse().find(one => one.comesBack) ?? null };
  }

  /** Text for a page that is still to be opened, as a copy of a tab has, or for the next of a series. `kept` is the text as it is
   *  kept here. Attempts with the same text are of the other tab, or of the times before, so none of them can end its wait. */
  expect(text: KeptForm): { forms: KeptForms; kept: KeptForm } {
    const kept: KeptForm = { id: crypto.randomUUID(), challenge: text.challenge, scenario: text.scenario, boxes: text.boxes, since: NEVER_ON_PAGE, comesBack: true };
    return { forms: new KeptForms(this.page, [...this.stay().waiting, kept]), kept };
  }

  /** Nothing goes back by itself any more, for example because the tab went to another challenge. */
  stay(why?: string): KeptForms {
    if (!this.waiting.some(one => one.comesBack)) return this;
    return new KeptForms(this.page, this.waiting.map(one => one.comesBack ? withWhy({ ...one, comesBack: false }, one.why ?? why) : one));
  }

  /** What became of one that was to go back: the boxes that did not get their text, and why. None means that all is on the page.
   *  `isPart` is for when the others did. */
  settle(id: string, left: KeptBox[], why: string, isPart = false): KeptForms {
    const found = this.find(id);
    if (!found) return this;
    if (!left.length) return this.forget(id);
    // A second look at the same leftovers finds none of them on the page, and they are leftovers all the same.
    const waiting = !isPart && found.isPart !== true ? untied(this.waiting) : [...this.waiting];
    return new KeptForms(this.page, waiting.map(one => {
      if (one.id !== id) return one;
      // One in doubt keeps its warning until some of it is in a form again.
      const { isInDoubt, isPart: wasPart, ...rest } = one;
      const next: KeptForm = { ...rest, boxes: left, comesBack: false, ...(isPart ? { isPart: true } : { ...(isInDoubt !== undefined ? { isInDoubt } : {}), ...(wasPart !== undefined ? { isPart: wasPart } : {}) }) };
      return next.isInDoubt === true ? next : { ...next, why };
    }));
  }

  forget(id: string): KeptForms { return new KeptForms(this.page, this.waiting.filter(one => one.id !== id)); }

  /**
   * Attempts as the Arena gave them. A waiting text that one of them sent since is not waiting any more: Send may have been pressed
   * on the page while nobody looked. `models` are those of this tab, as another tab can hold the same text for another model; empty
   * when they are not known. One that was about to go back in a form by itself stays under Write instead, with the reason: you may
   * have been about to go on with it.
   */
  learn(attempts: LearnedAttempt[], challenge: Challenge, models: string[]): KeptForms {
    if (!this.waiting.length) return this;
    const mine = attempts.filter(one => !models.length || models.includes(one.attempt.summary.model)).map(one => ({ ...one, parts: splitTexts(one.detail.sent) }));
    const wasSent = (one: KeptForm): boolean => {
      const title = challenge.scenarios.find(scenario => scenario.id === one.scenario)?.name;
      if (!wasOnPage(one) || one.challenge !== challenge.slug || title === undefined) return false;
      const texts = splitTexts(one.boxes.filter(box => box.text).map((box): NamedText => ({ name: box.name, text: box.text, ...(box.spot ? { spot: box.spot } : {}) })));
      const since = Date.parse(one.since) - CLOCKS_APART;
      return mine.some(({ attempt: { summary }, parts }) => summary.title === title && summary.date !== undefined && Date.parse(summary.date) > since && wasSentFrom(parts, texts));
    };
    const sent = new Set(this.waiting.filter(wasSent).map(one => one.id));
    if (!sent.size) return this;
    return new KeptForms(this.page, this.waiting.filter(one => one.comesBack || !sent.has(one.id))
      .map(one => sent.has(one.id) ? { ...one, comesBack: false, why: 'Attempts has one with this text, sent after you wrote it.' } : one));
  }
}

function withWhy(form: KeptForm, why: string | undefined): KeptForm {
  const { why: _, ...rest } = form;
  return why === undefined ? rest : { ...rest, why };
}

/** The text that the leftovers belonged to is not in the form any more, so they keep nothing from being sent. */
function untied(waiting: readonly KeptForm[]): KeptForm[] {
  return waiting.map(one => {
    if (one.isPart === undefined) return one;
    const { isPart: _, ...rest } = one;
    return rest;
  });
}
