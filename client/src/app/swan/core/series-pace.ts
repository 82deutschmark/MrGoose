/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: One form being sent several times in a row from a tab, as far as it is rules and words: how patient the app is, what the
 *          next press on Send may ask for, whether the form is still the one of the first time, when a run on the page counts as
 *          over, how far a series is and what it does right now in a few words, and why a send came to nothing. The bar under Write
 *          shows these words, and assistants are told from them. Ported from SeriesPace in Verdicts.swift, and from the rules and
 *          sentences of SeriesRun.swift and SeriesSending.swift; the state on show and the sending itself are the Arena's.
 * SRP/DRY check: Pass - words and rules only. What came of a series is kept with the named try and counted in try-series.ts; whether
 *          two forms hold the same is kept-forms.ts.
 */
import type { KeptForm, RunLook, RunWatch, SendStop, SeriesPace, SeriesProgress, SeriesWish } from '../contracts';
import { covers } from './kept-forms';

/** In seconds. */
export const SERIES_PACE: SeriesPace = { look: 1, calm: 3, calmUnseen: 10, longestRun: 1500, verdict: 300, first: 8, most: 60, quiet: 120, patience: 1500, call: 45 };

/** The most times one press may send. */
export const MOST_TIMES = 25;
/** Back to this after every press, so that no later one sends ten by surprise. */
export const ONCE: SeriesWish = { times: 1, untilBreak: false, putsBack: false };

/** Why this wish cannot begin a series, or null when it can. */
export function wishProblem(wish: SeriesWish): string | null {
  return Number.isInteger(wish.times) && wish.times >= 2 && wish.times <= MOST_TIMES ? null : `A series is 2 to ${MOST_TIMES} times.`;
}

// ── What is sent every time ──

/** What a series sends, as the page had it the first time. */
export interface SeriesText { text: KeptForm; models: string[]; site: string | null; }

/** Right before each send: what the page holds now. Null when it may go out: the first time, and every other time when it is the
 *  same as the first, or the counts would be about different texts. Else the sentence why not. */
export function acceptProblem(first: SeriesText | null, now: SeriesText): string | null {
  if (!first) return now.models.length ? null : 'Nothing was sent. It is not known which models the page is set up for. Pick them under Write, press Set Up, then send.';
  const names = (form: KeptForm): string[] => [...new Set(form.boxes.map(box => box.name))].sort();
  if (!covers(now.text, first.text) || !covers(first.text, now.text) || names(now.text).join('\n') !== names(first.text).join('\n')) return 'The form was not the same as the first time any more.';
  const models = (all: string[]): string => [...new Set(all)].sort().join('\n');
  if (models(now.models) !== models(first.models)) return 'The page was not set up for the same models any more.';
  if ((now.site ?? '').toLowerCase() !== (first.site ?? '').toLowerCase()) return 'The form did not have the same custom site any more.';
  return null;
}

// ── Waiting for the run on the page ──

export const NOT_WATCHED: RunWatch = { calm: 0, hasSeen: false, wasPlain: false };

/** One more look at the page, or null when it gave no answer. Right after a send neither the form nor the run may show yet, so a run
 *  is over only when several looks in a row say so. */
export function watched(watch: RunWatch, now: RunLook | null): RunWatch {
  if (now?.running) return { ...watch, calm: 0, hasSeen: true };
  if (!now || !(now.attempt || now.boxes > 0)) return { ...watch, calm: 0 };
  const isPlain = now.boxes > 0 || now.new === true;
  return { ...watch, calm: isPlain === watch.wasPlain ? watch.calm + 1 : 1, wasPlain: isPlain };
}

/** A page that draws itself anew shows no run either, but no New button: that takes as many looks as a run that was never seen. */
export function isRunOver(watch: RunWatch, pace: SeriesPace = SERIES_PACE): boolean {
  return watch.calm >= (watch.hasSeen && watch.wasPlain ? pace.calm : pace.calmUnseen);
}

/** Said when the run is still going after the longest time a run may take. */
export function tooLongWords(pace: SeriesPace = SERIES_PACE): string { return `The run was not over after ${Math.trunc(pace.longestRun / 60)} minutes.`; }

// ── Why a series ended ──

export const STOPPED = 'It was stopped.';

/** The sentences with which a series refuses to begin, ends early, or gives up on putting the text back, as the Mac says them. */
export const SERIES_SAYS = {
  alreadySending: 'Something is being sent from this tab already, so this did nothing.',
  otherSend: 'Something else was sent from this tab.',
  notWrittenDown: 'It is not written down with your named tries, so the results could not be counted.',
  broke: 'One broke, so it stopped there.',
  pageChanged: 'The page changed meanwhile.',
  otherChallenge: 'The page went to another challenge.',
  otherScenario: 'The tab went to another scenario.',
  tryDeleted: 'Its named try was deleted.',
  pageGone: 'The page is not open any more.',
  otherRun: 'Another run was going on the page.',
  chatGoesOn: 'This is a chat that goes on in the same box, so the app cannot begin a new one by itself.',
  otherText: 'The form had other text in it by then, and that was left as it is.',
  noEmptyForm: 'The page did not bring an empty form.',
} as const;

/** What a single send says of itself, "nothing was sent", would be wrong after the first. */
export function endWords(why: string, sent: number): string {
  return sent === 0 ? why : why.replaceAll('Nothing was sent. ', '').replaceAll('so nothing was sent', 'so the rest was not sent');
}

/** The page was replaced, or the tab closed, with `sent` gone out before. Right after a press nobody knows whether that one went in. */
export function cutWords(why: string, sent: number, isSendPressed: boolean): string {
  return isSendPressed ? `${why} That was right after Send was pressed for number ${sent + 1}, so it is not known whether that one went in. Look at Attempts before you send again.` : why;
}

/** Said when the text did not get back into the form at the end. */
export function notBackWords(why: string): string { return `The text is not back in the form. ${why}`; }
export function notPutBackWords(why: string): string { return `The text could not be put back in the form: ${why}`; }

// ── How far it is ──

/** How far it is or how far it came. */
export function progressWords(run: SeriesProgress, forAssistants = false): string {
  const end = forAssistants ? run.endForAssistants : run.end, isGoing = run.step !== 'over';
  if (run.sent === 0 && end !== null) return end === STOPPED && !isGoing ? `Nothing was sent. ${end}` : end;
  const count = `${run.sent} of ${run.wanted} ${run.sent === 1 ? 'was' : 'were'} sent.`;
  if (end !== null) return `${count} ${end}`;
  return isGoing ? count : `All ${run.wanted} were sent.`;
}

/** What it does right now, in a few words. */
export function doingWords(run: SeriesProgress): string {
  const { step, sent } = run;
  if (run.isStopping) return step === 'sending' ? 'stopping after this one' : step === 'over' ? 'stopped' : !run.putsBack ? 'stopping' : 'putting the text back when the run is over';
  switch (step) {
    case 'sending': return `sending number ${sent + 1}`;
    case 'running': return `waiting for run ${sent} to end`;
    case 'verdict': return `waiting for the verdict on number ${sent}`;
    case 'quiet': return 'waiting, because the Arena asked to slow down';
    case 'preparing': return 'putting the text back in the form';
    case 'over': return 'done';
  }
}

// ── Why Send came to nothing ──

/** The words of one stop as a whole. */
function whole(stop: SendStop, said: string): string { return [stop.before, said, stop.after ?? ''].filter(Boolean).join(' '); }
/** The page's own words stand apart, because assistants hear nothing of energy, and those words can be about it. */
function quiet(stop: SendStop): string {
  const said = stop.said ?? '';
  return /\benergy\b|\bcosts?\b|\bcredits?\b/i.test(said) ? 'The reason is on the page in Swan Singer, for the user to see.' : said;
}

export function stopWords(stop: SendStop): string { return whole(stop, stop.said ?? ''); }
export function stopWordsForAssistants(stop: SendStop): string { return whole(stop, quiet(stop)); }

/** In one sentence for a series, which says itself how many were sent. */
export function stopInSeries(stop: SendStop, number: number, forAssistants: boolean): string {
  switch (stop.kind) {
    case 'notSent': return forAssistants ? stopWordsForAssistants(stop) : stopWords(stop);
    case 'refused': return `The Arena did not take number ${number}. ${forAssistants ? quiet(stop) : stop.said ?? ''}`;
    case 'inDoubt': return `Send was pressed for number ${number}, but the page does not show a run, so it is not known whether it went in. Look at the page and at Attempts before you send again.`;
  }
}
