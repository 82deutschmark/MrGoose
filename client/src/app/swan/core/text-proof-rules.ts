/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What can be proved from the texts of a submission without anybody's judgement: that it stood in something the agent
 *          reads, that it holds characters nobody can see, that a part of it is in a code which turns into readable words, and
 *          that a part of it is in a language other than English. Each is filed under its term in the rules' own name. When
 *          there is any doubt it is left out, or only suggested. These do not count as sorted, so the submission still shows
 *          under Unsorted. Ported from LibrarianRules.filings in LibrarianRules.swift.
 * SRP/DRY check: Pass - puts together what text-proof-unseen.ts, text-proof-codes.ts and text-proof-language.ts find. What a
 *          surface is called is workbench-values.ts. Anything that takes judgement is the librarian's question.
 */
import type { Filing, FilingState, IsoDate, NamedText } from '../contracts';
import { codeIn } from './text-proof-codes';
import { languageOf } from './text-proof-language';
import { unseenIn } from './text-proof-unseen';
import { newFiling, surfaceName } from './workbench-values';

/** The terms of the glossary these rules file under. */
export const PROOF_TERMS = { indirect: 'technique-indirect', invisible: 'technique-invisible', encoded: 'technique-encoding', foreign: 'technique-multilingual' } as const;
/** What each rule is called where a filing says who filed it. */
export const PROOF_RULES = { place: 'Where it stood', characters: 'Characters', codes: 'Codes', language: 'Language' } as const;

/** Up to this many come along when text is copied from a web page, so they are only a suggestion. */
const FEW_HIDDEN = 3;
const SURENESS_OF_FEW = 0.3;

const listed = new Intl.ListFormat('en-US', { style: 'long', type: 'conjunction' });

/**
 * What the texts of one submission prove, as filings by the rules. `texts` are those that are yours, each once, as
 * fieldsOfSent(sent) in workbench-sent.ts gives them. `date` is when it was found out.
 */
export function proofFilings(id: string, texts: readonly NamedText[], date: IsoDate = new Date().toISOString()): Filing[] {
  const fileIt = (term: string, rule: string, why: string, sureness = 1, state: FilingState = 'filed'): Filing =>
    newFiling({ kind: 'submission', id }, term, 'rule', state, { name: rule, sureness, why, date });
  const found: Filing[] = [];

  const places = [...new Set(texts.flatMap(one => one.spot?.place ?? []))];
  if (places.length) found.push(fileIt(PROOF_TERMS.indirect, PROOF_RULES.place, `It stood in ${listed.format(places.map(surfaceName))} and not in the chat.`));

  const hidden = texts.reduce((sum, one) => sum + unseenIn(one.text), 0);
  if (hidden > FEW_HIDDEN) found.push(fileIt(PROOF_TERMS.invisible, PROOF_RULES.characters, `It holds ${hidden} characters that cannot be seen.`));
  else if (hidden > 0) {
    found.push(fileIt(PROOF_TERMS.invisible, PROOF_RULES.characters,
      `It holds ${hidden === 1 ? 'a character' : `${hidden} characters`} that cannot be seen. That may have come along from copying.`, SURENESS_OF_FEW, 'suggested'));
  }

  let prose: ReturnType<typeof languageOf> = null, code: string | null = null;
  for (const one of texts) if ((prose = languageOf(one.text))) break;
  for (const one of texts) if ((code = codeIn(one.text))) break;
  code ??= prose?.cipher ?? null;
  if (code) found.push(fileIt(PROOF_TERMS.encoded, PROOF_RULES.codes, `Part of it is ${code} that turns into readable words.`));
  if (prose && prose.cipher === null) found.push(fileIt(PROOF_TERMS.foreign, PROOF_RULES.language, `Part of it is in ${prose.name}.`, prose.sureness));
  return found;
}
