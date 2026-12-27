/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: One text into one language with Google's free web service, for a click on "Ask Google" and nothing else. The engine
 *          cuts the text and reads the answers, the backend asks, one piece after the other, and this joins them again. It
 *          stops at the first piece that fails. Ported from `google` in Translator.swift.
 * SRP/DRY check: Pass - the order of the calls and the sentences for what goes wrong. When Google may be asked again is
 *          script-translator.ts.
 */
import type { Answer, SwanBackend, SwanEngine, TranslateLanguage } from '../contracts';

const REFUSED = 'Google is refusing more requests for now. Wait a while, or switch to one of your own models.';

/** `refused`: Google said to slow down, so asking on would only make it worse. */
export type GoogleAnswer = { text: string } | { problem: string; refused: boolean };
type Engine = Pick<SwanEngine, 'translateSplit' | 'translateParse'>;

export async function googleTranslation(text: string, language: TranslateLanguage, engine: Engine, backend: SwanBackend, signal: AbortSignal): Promise<GoogleAnswer> {
  const failed = (problem: string): GoogleAnswer => ({ problem, refused: false });
  const pieces = await engine.translateSplit(text);
  if ('problem' in pieces) return failed(pieces.problem);
  let result = '';
  for (const { lead, body, trail } of pieces) {
    if (signal.aborted) return failed('Stopped');
    if (!body) { result += lead; continue; }
    const answer = await backend.call('POST /api/swan/google', null, { text: body, code: language.code }, signal);
    if ('problem' in answer) return failed(answer.problem);
    if (isRefusal(answer.status)) return { problem: REFUSED, refused: true };
    if (answer.status !== 200) return failed(`Google Translate answered with error ${answer.status}. Try again later.`);
    const read: Answer<{ text: string }> = await engine.translateParse(answer.body);
    if ('problem' in read) return failed(read.problem);
    if (!read.text) return failed('Google sent back an empty translation.');
    result += lead + read.text + trail;
  }
  // An unknown language gets the text back untouched, which must not pass for a translation. Text without letters, such as a
  // number, really is the same in every language.
  if (result === text && language.code !== 'en' && /\p{Alphabetic}/u.test(text)) {
    return failed(`Google sent the text back unchanged. It may already be ${language.label}, or have nothing to translate.`);
  }
  return { text: result };
}

/** It sends blocked visitors to a "Sorry" page, so a redirect is a refusal too. */
function isRefusal(status: number): boolean { return status === 429 || status === 403 || (status >= 300 && status < 400); }
