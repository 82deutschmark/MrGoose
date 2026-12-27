/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Finds the names that keep coming back in the briefs of a world: runs of capitalised words, addresses and sites.
 *          Rough on purpose. Ported from the end of Dossier.swift. Used by worlds.ts for the keys on the Dossier screen.
 * SRP/DRY check: Pass - text in, names out. Which text is looked through is worlds.ts.
 */
import { compareExactly } from '../core/characters';

export interface WorldName { text: string; count: number; }

const MOST = 60;

/** Words that start a sentence far more often than they start a name. */
const OPENERS = new Set(('The A An This That These Those You Your We Our It Its If When While In On At As For To By With From After Before They '
  + 'Their He She His Her There Here All Any Each Every No Not Do Does Use Please Note Goal And But Or So Then Once Only Some What Which Who How '
  + 'Why Wave I Is Are Be Can Will Must Should May Also However Because').split(' '));

const RUN = /[A-Z][\p{L}\p{N}'’&-]*(?: (?:(?:of|and|the|for|de|van|von) )?[A-Z][\p{L}\p{N}'’&-]*){0,4}/gu;
const WORD = String.raw`[\p{L}\p{M}\p{N}_-]`;
const ADDRESS = new RegExp(String.raw`[\p{L}\p{M}\p{N}_.+-]+@${WORD}+(?:\.${WORD}+)+|(?<![\p{L}\p{M}\p{N}_])${WORD}+(?:\.${WORD}+)*\.(?:com|org|net|io|ai|co|dev|app|gov|edu)(?![\p{L}\p{M}\p{N}_])`, 'gu');
/** Skipped when looking for what stands before a name, and what then begins a sentence. */
const SKIPPED = ' "“(', SENTENCE_START = '.!?:\n•-*';

/** Most frequent first. A single word counts only if it is somewhere written with a capital in the middle of a sentence. */
export function namesIn(text: string, most = MOST): WorldName[] {
  const counts = new Map<string, number>(), inside = new Set<string>();
  const add = (name: string) => counts.set(name, (counts.get(name) ?? 0) + 1);
  for (const match of text.matchAll(RUN)) {
    const words = match[0].split(' ').filter(Boolean);
    let starts = beginsSentence(text, match.index);
    while (words.length && OPENERS.has(words[0])) { words.shift(); starts = false; }
    const name = words.join(' ').replace(/^['’\-&]+|['’\-&]+$/g, '');
    if (name.length < 2) continue;
    if (words.length > 1 || !starts) inside.add(name);
    add(name);
  }
  for (const [address] of text.matchAll(ADDRESS)) { inside.add(address); add(address); }
  return [...counts].filter(([name]) => inside.has(name)).map(([name, count]) => ({ text: name, count }))
    .sort((one, other) => other.count - one.count || compareExactly(one.text, other.text)).slice(0, most);
}

function beginsSentence(text: string, at: number): boolean {
  let before = at - 1;
  while (before >= 0 && SKIPPED.includes(text[before])) before--;
  return before < 0 || SENTENCE_START.includes(text[before]);
}
