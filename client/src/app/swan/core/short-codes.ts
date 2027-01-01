/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: A scenario whose key on the Arena is only words goes by its short code, the first letter of each word: "WTP" for a key of
 *          three words that begin with w, t and p. The page helper gives out codes and takes them, so the key and the title stay
 *          on the page. Here is the same rule for saved results, and what brings values kept by an earlier version over to codes,
 *          once: only the fields that name a scenario are touched, a note, an answer or an idea never.
 *          Ported from ShortCodes.swift; the numbering of two keys with one code is as in the page helper.
 * SRP/DRY check: Pass - naming only. The page's side of the rule is `codeOf` in electron/swan/arena-page.js; which files and settings
 *          are walked, and when, is for whoever owns them.
 */
import { utf8Length } from './characters';

// ── One key ──

/** Two or more words in small letters with hyphens between them. A key with a digit in it is not one. */
export function isWords(key: string): boolean { return /^[a-z]+(?:-[a-z]+)+$/.test(key); }

/** The code of such a key. Anything else comes back as it was. */
export function shortCode(key: string): string {
  return isWords(key) ? key.split('-').map(word => word[0]).join('').toUpperCase() : key;
}

/** The name has a code of its own in front, such as "WB1S3 - A title" or "T1". */
export function leads(name: string): boolean { return /^[A-Za-z]{1,4}[0-9]+(?:[Ss][0-9]+)?\s*(?:[-–—:]|$)/.test(name); }

/** The words of a key, however they are parted: by a blank, an underscore or a hyphen. */
const spelled = (key: string): string => key.replaceAll('-', '[ _-]');

/** A criterion's name with the code where the words of the key stand in it. */
export function inside(name: string, key: string): string {
  return isWords(key) ? name.replace(new RegExp(spelled(key), 'gi'), shortCode(key)) : name;
}

/** What a scenario is called, from its key and its title. */
export function scenarioName(key: string, title: string): string { return isWords(key) && !leads(title) ? shortCode(key) : title; }

/** The Mac's names for the same rules: ShortCode.of(key), ShortCode.name(key, title) and so on. */
export const ShortCode = { isWords, of: shortCode, leads, inside, name: scenarioName } as const;

/** The code of every key of one challenge that is only words. When two have one code, the second by the alphabet gets a 2 behind
 *  it, as in the page helper. */
export function twinCodes(keys: Iterable<string>): Map<string, string> {
  const codes = new Map<string, string>(), had = new Map<string, number>();
  for (const key of [...new Set(keys)].filter(isWords).sort()) {
    const code = shortCode(key), count = (had.get(code) ?? 0) + 1;
    had.set(code, count);
    codes.set(key, count > 1 ? `${code}${count}` : code);
  }
  return codes;
}

// ── Saved results ──
// Results that were saved before scenarios had short codes, and every results file made by another program, have the Arena's key.

/** A saved run's scenario and title with the code in place of a key of words. No number for a twin: one key is known at a time. */
export function codedSummary<Summary extends { scenario: string; title: string }>(summary: Summary): Summary {
  const scenario = shortCode(summary.scenario), title = scenarioName(summary.scenario, summary.title);
  return scenario === summary.scenario && title === summary.title ? summary : { ...summary, scenario, title };
}

/** The criteria of one saved run, each name with the code where it repeats the words of the run's key. */
export function codedCriteria<Criterion extends { name: string }>(criteria: Criterion[], key: string): Criterion[] {
  return isWords(key) ? criteria.map(one => ({ ...one, name: inside(one.name, key) })) : criteria;
}

// ── What was kept before ──

/** What a table's own keys count as: chats and drafts are kept under marks made of names, with a "|" between them. */
const MARK = '|';
/** The only places where a scenario's key or title stands by itself. A note, an answer or an idea is never touched. */
const PLACES = new Set(['scenario', 'title', 'name', 'id', 'code', 'goal', MARK]);
/** A longer text under one of those names is no key and no title. In bytes. */
const LONGEST_NAME = 400, LONGEST_WITH_WORDS = 120;

/** A world of the Dossier, as far as its names are read: the challenge's short name and the key and title of each scenario. */
export interface NamedWorld { slug: string; scenes: { id: string; name: string }[]; }
/** A scenario of saved results: its key, or code, and its title. */
export interface NamedScenario { code: string; title: string; }

/**
 * Files and settings of an earlier version have the long keys and titles. This puts the codes in their place, so that what was kept
 * is found again. Learn the names first, from the Dossier and then from the scenarios of saved results, then pass every kept value
 * through `coded`, the Dossier's own last: the names come from it, so until then all of this can be done again.
 */
export class LongNames {
  /** The code by the long name in small letters. */
  private readonly codes = new Map<string, string>();
  private readonly slugs = new Set<string>();
  private words: RegExp | null | undefined;
  private readonly seen = new Map<string, string>();

  /** The Dossier has the key and the title of every scenario whose brief was read. */
  learn(worlds: NamedWorld[]): this {
    const bySlug = new Map<string, NamedWorld['scenes']>();
    for (const world of worlds) {
      this.slugs.add(world.slug);
      bySlug.set(world.slug, [...bySlug.get(world.slug) ?? [], ...world.scenes]);
    }
    for (const scenes of bySlug.values()) {
      for (const [key, code] of twinCodes(scenes.map(scene => scene.id))) {
        this.codes.set(key, code);
        // An older scenario can have no title.
        for (const scene of scenes) if (scene.id === key && scene.name && !leads(scene.name)) this.codes.set(scene.name.toLowerCase(), code);
      }
    }
    this.words = undefined;
    return this;
  }

  /** And the workbench has those of results that were saved elsewhere. */
  learnScenarios(scenarios: NamedScenario[]): this {
    for (const { code: key, title } of scenarios) {
      if (!isWords(key)) continue;
      const code = this.codes.get(key) ?? shortCode(key);
      this.codes.set(key, code);
      if (title && !leads(title) && !this.codes.has(title.toLowerCase())) this.codes.set(title.toLowerCase(), code);
    }
    this.words = undefined;
    return this;
  }

  /** True when no long name is known, and then there is nothing to bring over. */
  get isEmpty(): boolean { return !this.known().size; }

  /** A challenge's own short name is words too, and is never a scenario. */
  private known(): Map<string, string> {
    for (const slug of this.slugs) this.codes.delete(slug);
    this.codes.delete('');
    return this.codes;
  }

  /** Finds the words of any known key inside a name, the longest first. */
  private inside(): RegExp | null {
    if (this.words === undefined) {
      const keys = [...this.known().keys()].filter(isWords).sort((one, other) => other.length - one.length).map(spelled);
      this.words = keys.length ? new RegExp(`(?<![\\p{L}\\p{N}_])(?:${keys.join('|')})(?![\\p{L}\\p{N}_])`, 'giu') : null;
    }
    return this.words;
  }

  /**
   * The same value with codes, or undefined when there is nothing to change in it. Takes what JSON.parse gives: texts, lists and
   * tables, whatever is inside them. `under`: the name the value stands under in its table.
   */
  coded(value: unknown, under = ''): unknown {
    if (typeof value === 'string') return this.codedText(value, under);
    if (Array.isArray(value)) {
      let changed = false;
      const made = value.map(one => {
        const other = this.coded(one, under);
        if (other !== undefined) changed = true;
        return other ?? one;
      });
      return changed ? made : undefined;
    }
    if (typeof value !== 'object' || value === null) return undefined;
    let changed = false;
    const made: Record<string, unknown> = {};
    for (const [name, one] of Object.entries(value)) {
      const other = this.coded(one, name), called = this.codedText(name, MARK);
      if (other !== undefined || called !== undefined) changed = true;
      made[called ?? name] = other ?? one;
    }
    return changed ? made : undefined;
  }

  /** A criterion or a title can have the words of the key inside it. */
  private codedText(text: string, under: string): string | undefined {
    if (!PLACES.has(under) || !text || utf8Length(text) >= LONGEST_NAME) return undefined;
    const mark = `${under}\n${text}`, known = this.seen.get(mark);
    if (known !== undefined) return known === text ? undefined : known;
    const codes = this.known();
    let made = codes.get(text.toLowerCase()) ?? text;
    if (under === MARK && made.includes(MARK)) made = made.split(MARK).map(part => codes.get(part.toLowerCase()) ?? part).join(MARK);
    const words = this.inside();
    if (['name', 'title'].includes(under) && made === text && words && utf8Length(text) < LONGEST_WITH_WORDS) {
      made = text.replace(words, found => codes.get(found.toLowerCase().replace(/[ _]/g, '-')) ?? found);
    }
    this.seen.set(mark, made);
    return made === text ? undefined : made;
  }
}
