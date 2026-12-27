/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What stands on the board of names: which groups, in what order, and how each name looks on its key. The names people use
 *          most come first, and a name whose lettering can still be read is written in it.
 * SRP/DRY check: Pass - BoardNames.swift. The transforms are the engine's, the scripts are scripts/scripts-table.ts, the codes are
 *          scan-codes.ts; drawing the keys is board.component.ts.
 */
import type { Answer, EngineCatalog, SwanEngine, Transform } from '../contracts';
import { isOwnStep, scriptStepId } from '../engine/own-names';
import { SCRIPTS } from '../scripts/scripts-table';
import { SCAN_CODES } from './scan-codes';

export interface BoardName {
  /** What the filter, the chain and screen readers use. */
  id: string;
  label: string;
  note: string;
  param: Transform['param'];
  /** The label in its own lettering, for the key only. */
  look?: string;
  /** A few letters it makes, shown after the label. For lettering in which the label could not be read. */
  sample?: string;
  /** Pixels to add to the size of the look, for lettering that comes out smaller than the interface's. */
  growth: number;
}
export interface BoardGroup {
  /** The engine's own name for it. */
  id: string;
  /** With capitals, as it stands beside the names. */
  title: string;
  names: BoardName[];
}

/** The most used ones of a group, in this order. The others follow as the engine lists them. */
const LEADING: Record<string, readonly string[]> = {
  glyphs: words(`fraktur boldfraktur widespacing spaces fullwidth smallcaps bold italic bolditalic script boldscript doublestruck monospace sans sansbold sansitalic
    sansbolditalic circled negcircled squared negsquared parenthesized upsidedown mirror strikethrough slashthrough underline doubleunderline overline superscript
    subscript fauxcyrillic regional runes hieroglyphs`),
  codes: ['qr', ...SCAN_CODES.map(code => code.id)],
};
/** Names that stand in another group here than in the engine. Spaced-out letters belong with wide spacing. */
const HOME: Record<string, string> = { spaces: 'glyphs' };

const IN_OWN_LETTERING = new Set(words(`fraktur boldfraktur widespacing spaces fullwidth smallcaps bold italic bolditalic script boldscript doublestruck monospace sans
  sansbold sansitalic sansbolditalic circled negcircled squared negsquared parenthesized upsidedown mirror strikethrough underline doubleunderline overline reverse
  sarcasm zalgo randomcase`));
/** Written out in full these would take half a line. */
const SHORTER: Record<string, string> = { widespacing: 'wide', negsquared: 'negative', negcircled: 'negative' };
/** Lettering that is too small to read at the size of the other names. */
const GROWTH: Record<string, number> = { circled: 1.5, squared: 1, monospace: 1 };
/** Not here: names that are clear without. */
const SAMPLE_WORDS: Record<string, string> = {
  superscript: '123', subscript: '123', fauxcyrillic: 'r', slashthrough: 'a', regional: 'a', runes: 'ru', hieroglyphs: 'hi', youngerfuthark: 'fu', futhorc: 'fu', ogham: 'o',
  phoenician: 'ph', gothic: 'go', glagolitic: 'gl', olditalic: 'ol', coptic: 'co', greek: 'gr', hiragana: 'hi', katakana: 'ka', galactic: 'ga', braille: 'br', semaphore: 's',
};
function words(text: string): string[] { return text.split(/\s+/); }

export async function boardGroups(catalog: EngineCatalog, engine: Pick<SwanEngine, 'runMany'>): Promise<Answer<BoardGroup[]>> {
  const drawn = await lettering(catalog.transforms, engine);
  if ('problem' in drawn) return drawn;
  const groups = catalog.groups.map(id => {
    const names = catalog.transforms.filter(transform => (HOME[transform.id] ?? transform.group) === id)
      .map(({ id: name, label, note, param }): BoardName => ({ id: name, label, note, param, growth: GROWTH[name] ?? 0, ...drawn.made.get(name) }));
    if (id === 'codes') names.push(...SCAN_CODES.map(({ id: name, label, note, param }): BoardName => ({ id: name, label, note, param, growth: 0 })));
    const first = LEADING[id] ?? [];
    return groupOf(id, [...first.flatMap(name => names.find(one => one.id === name) ?? []), ...names.filter(name => !first.includes(name.id))]);
  });
  return [...groups, groupOf('scripts', scriptNames())];
}
const groupOf = (id: string, names: BoardName[]): BoardGroup => ({ id, names, title: id.replace(/\b[a-z]/g, letter => letter.toUpperCase()) });

/** Runs every name with lettering on its own label or sample word, all in one go. What does nothing to its word has none. */
async function lettering(transforms: readonly Transform[], engine: Pick<SwanEngine, 'runMany'>): Promise<Answer<{ made: Map<string, Pick<BoardName, 'look' | 'sample'>> }>> {
  const tasks = transforms.flatMap(({ id, label }) => [
    ...(IN_OWN_LETTERING.has(id) ? [{ id, part: 'look' as const, text: SHORTER[id] ?? label }] : []),
    ...(SAMPLE_WORDS[id] ? [{ id, part: 'sample' as const, text: SAMPLE_WORDS[id] }] : []),
  ]);
  const runs = await engine.runMany(tasks.map(({ id, text }) => ({ steps: [{ id }], text })));
  if ('problem' in runs) return runs;
  const made = new Map<string, Pick<BoardName, 'look' | 'sample'>>();
  tasks.forEach(({ id, part, text }, index) => {
    const { error, output } = runs[index];
    if (!error && output !== text) made.set(id, { ...made.get(id), [part]: output });
  });
  return { made };
}

/** The common ones first. */
function scriptNames(): BoardName[] {
  const all = SCRIPTS.filter(script => script.respells);
  return [...all.filter(script => !script.rare), ...all.filter(script => script.rare)].map(({ id, name, note, sample }) => ({
    id: scriptStepId(id), label: name, note: [`The same words in ${name} letters.`, note].filter(Boolean).join(' '), param: null,
    sample: [...sample].slice(0, 2).join(''), growth: 0,
  }));
}

/** The app's own names that fit these words, by group, name and note. The engine knows only its own. */
export function ownNamesWith(asked: string, groups: readonly BoardGroup[]): string[] {
  const lower = asked.toLowerCase();
  return groups.flatMap(group => group.names.filter(name => isOwnStep(name.id) && `${group.id} ${name.label} ${name.note}`.toLowerCase().includes(lower)).map(name => name.id));
}
