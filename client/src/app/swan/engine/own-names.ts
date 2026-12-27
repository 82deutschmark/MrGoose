/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The steps the app runs itself, because the text engine does not know them: "script:Arab" respells a text through the
 *          backend, "code:small-qr" draws a small code in the client. Says which name is which, and lets the scan codes join in.
 * SRP/DRY check: Pass - names only. Running them is mixed-chains.ts; drawing codes belongs to the screens that have them.
 */
import { InjectionToken } from '@angular/core';
import type { Answer, OwnStepPrefix } from '../contracts';

const SCRIPT: OwnStepPrefix = 'script:';
const CODE: OwnStepPrefix = 'code:';

/** The scripts that respell a Latin text. Han, Japanese and plain Latin are only for translating. */
export const RESPELLING_SCRIPTS: readonly string[] = [
  'Arab', 'Hebr', 'Arab2', 'Hebr2', 'Syrc', 'Thaa', 'Nkoo', 'Adlm', 'Mong', 'Hira', 'Kana', 'Bopo', 'Viet', 'LatnPl', 'LatnTr', 'LatnCs', 'LatnMix',
  'Cyrl', 'CyrlUk', 'CyrlBe', 'Cyrl2', 'Grek', 'Grek2', 'Armn', 'Armn2', 'Geor', 'Geor2', 'Ethi', 'Ethi2', 'Tfng', 'Deva', 'Deva2', 'Beng', 'Beng2',
  'Guru', 'Gujr', 'Orya', 'Taml', 'Telu', 'Knda', 'Mlym', 'Sinh', 'Tibt', 'Mymr', 'Thai', 'Laoo', 'Khmr', 'Hang', 'Hang2', 'Cher', 'Cans', 'Dsrt',
  'Shaw', 'Linb', 'Xpeo',
];

/** The small codes as steps of a chain. An answer comes at once; a text that does not fit a code gives a problem. */
export interface CodeSteps {
  /** Whole ids, such as "code:small-qr". */
  readonly ids: readonly string[];
  run(id: string, text: string, param?: string): Answer<{ text: string }>;
}
/** Given by whoever draws the codes. Without it, a code in a chain fails with a sentence. */
export const CODE_STEPS = new InjectionToken<CodeSteps>('CODE_STEPS');

export function isOwnStep(id: string): boolean { return id.startsWith(SCRIPT) || id.startsWith(CODE); }
/** Null for a step that is no script. */
export function scriptOf(id: string): string | null { return id.startsWith(SCRIPT) ? id.slice(SCRIPT.length) : null; }
export function scriptStepId(script: string): string { return SCRIPT + script; }
