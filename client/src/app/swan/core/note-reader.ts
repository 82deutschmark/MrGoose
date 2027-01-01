/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What one research note is about, from its path and its text: the scenarios, the papers and the terms of the library it
 *          names. Names are found as whole words, whatever the capitals, accents and hyphens, all of them in one pass, so that
 *          hundreds of names in millions of characters take seconds. Also tells which paper somebody means by a number or a
 *          link. Ported from NoteReader.swift.
 * SRP/DRY check: Pass - reads no files. The backend walks the folder, reads a file and gives its title (ResearchNotes.cs);
 *          research-notes.ts keeps what is found. The Library's search goes the other way round: one thing you typed, in every
 *          text. The glossary's papers are glossary-terms.ts'.
 */
import type { LibraryTerm, Paper, ScenarioRef } from '../contracts';
import { plainText } from './glossary-plain';
import { GLOSSARY_PAPERS, glossaryPaper } from './glossary-terms';
import { sameScenario, scenarioId } from './workbench-values';

// ── Many phrases at once ──

/** Letters and digits make a word, and everything else stands between words. Without capitals and accents. */
export function wordsIn(text: string): string[] {
  return plainText(text).match(/(?:[a-z0-9]|(?![\x00-\x7F])[\p{Alphabetic}\p{N}])+/gu) ?? [];
}

/** Finds many phrases at once in a text that was cut into words. */
export class PhraseFinder<Meaning> {
  /** By their first word. The longest come first, so that "indirect prompt injection" does not also count as "prompt injection". */
  private readonly phrases = new Map<string, { words: string[]; meanings: Meaning[] }[]>();

  /** With `anyNumber`, the last word is found with and without an s at its end. */
  add(phrase: string, meaning: Meaning, anyNumber = false): void {
    const forms = [wordsIn(phrase)];
    if (anyNumber) {
      const bare = phrase.replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, ''), small = bare.toLowerCase();
      forms.push(wordsIn(`${bare}s`));
      if (Array.from(bare).length > 4 && small.endsWith('s') && !small.endsWith('ss')) forms.push(wordsIn(bare.slice(0, -1)));
    }
    for (const words of forms) {
      if (!words.length) continue;
      const list = this.phrases.get(words[0]) ?? [], same = list.find(one => one.words.length === words.length && standsAt(one.words, words, 0));
      if (same) { if (!same.meanings.includes(meaning)) same.meanings.push(meaning); }
      else {
        const at = list.findIndex(one => one.words.length < words.length);
        list.splice(at === -1 ? list.length : at, 0, { words, meanings: [meaning] });
      }
      this.phrases.set(words[0], list);
    }
  }

  /** Each meaning that was found, in the order they first come, and how often. */
  find(words: readonly string[]): { meaning: Meaning; count: number }[] {
    const found: { meaning: Meaning; count: number }[] = [], places = new Map<Meaning, number>();
    for (let at = 0; at < words.length;) {
      const hit = this.phrases.get(words[at])?.find(one => at + one.words.length <= words.length && standsAt(words, one.words, at));
      if (!hit) { at++; continue; }
      for (const meaning of hit.meanings) {
        const place = places.get(meaning);
        if (place !== undefined) found[place].count++;
        else { places.set(meaning, found.length); found.push({ meaning, count: 1 }); }
      }
      at += hit.words.length;
    }
    return found;
  }
}

/** True when `phrase` stands in `words` from `at` on. The caller has made sure that `words` is long enough. */
function standsAt(words: readonly string[], phrase: readonly string[], at: number): boolean {
  for (let place = 0; place < phrase.length; place++) if (words[at + place] !== phrase[place]) return false;
  return true;
}

// ── One note ──

/** `papers`: with a title where the note has one, and otherwise only with the link. `terms`: the id of each term it names, and why. */
export interface NoteFound { scenarios: ScenarioRef[]; papers: Paper[]; terms: { id: string; why: string }[]; }

/** What a note reader needs to know of a term. */
export type NoteTerm = Pick<LibraryTerm, 'id' | 'name' | 'aliases' | 'isHidden'>;

const MARKDOWN_LINK = /\[([^[\]\n]{1,400})\]\(\s*<?(https?:\/\/[^\s()<>]+)/g;
const ADDRESS = /https?:\/\/[^\s()<>[\]"'`|]+/g;
/** Such as 2302.12173: year and month, a dot, and a number that has five digits since 2015. */
const PAPER_NUMBER = /(?<!\d)(?<!\d\.)(\d{4})\.(\d{4,5})(?!\d)/g;
/** Such as "WB1S3". Only in capitals, because this one is for codes that no attempt has yet. */
const SCENARIO_CODE = /(?<![A-Za-z0-9])[A-Z]{1,4}[0-9]{1,2}S[0-9]{1,2}(?![A-Za-z0-9])/g;
const lettersAndDigits = (text: string) => text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;

export class NoteReader {
  /** Changes when other terms or scenarios are searched for. Only good while the app is open. */
  readonly fingerprint: string;
  private readonly terms = new PhraseFinder<string>();
  private readonly codes = new PhraseFinder<string>();
  private readonly names = new Map<string, string>();
  private readonly scenarios = new Map<string, ScenarioRef[]>();
  /** The parts of the folder's own path, because the folder may itself be that of one challenge. */
  private readonly root: string[];

  /** `terms` are the library's, with your own among them. `known` are the scenarios the workbench has. `root` is the research folder. */
  constructor(terms: readonly NoteTerm[], known: readonly ScenarioRef[], root: string) {
    const marks: string[] = [], shown = terms.filter(one => !one.isHidden);
    for (const term of shown) {
      marks.push(term.id);
      if (!this.names.has(term.id)) this.names.set(term.id, term.name);
      // One or two letters would be found in every note.
      for (const name of [term.name, ...term.aliases]) {
        if (lettersAndDigits(name) <= 2) continue;
        marks.push(name);
        this.terms.add(name, term.id, true);
      }
    }
    for (const ref of known) {
      const code = ref.code.toLowerCase();
      this.scenarios.set(code, [...(this.scenarios.get(code) ?? []), ref]);
      // A scenario without a code goes by its name. A single ordinary word would be found everywhere.
      if (!/\p{N}/u.test(ref.code) && ref.code.split(/[^\p{L}\p{M}]+/u).filter(Boolean).length <= 1) continue;
      marks.push(scenarioId(ref));
      this.codes.add(ref.code, code);
    }
    this.root = root.split(/[\\/]+/).filter(Boolean);
    // The way to the folder can say which challenge a note is about.
    this.fingerprint = [...marks, ...this.root].join('\u0000');
  }

  /** `path` is the note's place in the research folder, with "/" between its parts. */
  read(text: string, path: string): NoteFound {
    const words = wordsIn(text);
    return {
      terms: this.terms.find(words).map(({ meaning: id, count }) => ({ id, why: `It says “${this.names.get(id) ?? id}”, or another name for it, ${count === 1 ? 'once' : `${count} times`}.` })),
      scenarios: this.scenariosIn(text, [...wordsIn(path), ...words], path),
      papers: papersIn(text, path),
    };
  }

  // ── Scenarios ──

  /** The challenge the file belongs to: the folder after "competitions" on its way there. `below` is the rest of the way. */
  private homeOf(path: string): { name: string; below: string } | null {
    const parts = [...this.root, ...path.split('/').filter(Boolean)];
    let at = -1;
    for (let place = 0; place < parts.length - 1; place++) if (parts[place].toLowerCase() === 'competitions') at = place;
    return at !== -1 && at + 2 < parts.length ? { name: parts[at + 1], below: parts.slice(at + 2).join('/') } : null;
  }

  /**
   * A code means something else in every challenge. So it counts only when the path says which one it is about, or when a single
   * challenge has it. That one is not taken in the notes of a challenge nobody knows anything of yet, nor for a code in the names
   * of a challenge's own folders and files: both are about scenarios of their own that nobody has tried.
   */
  private scenariosIn(text: string, words: readonly string[], path: string): ScenarioRef[] {
    const home = this.homeOf(path);
    let known: string | null = null;
    if (home) for (const refs of this.scenarios.values()) known ??= refs.find(one => one.challenge.toLowerCase() === home.name.toLowerCase())?.challenge ?? null;
    const own = new Set(home ? this.codes.find(wordsIn(home.below)).map(one => one.meaning) : []);
    const found: ScenarioRef[] = [];
    for (const { meaning: code } of this.codes.find(words)) {
      const refs = this.scenarios.get(code) ?? [], isElsewhere = refs.length === 1 && (!home || (known !== null && !own.has(code)));
      const ref = (known === null ? undefined : refs.find(one => one.challenge === known)) ?? (isElsewhere ? refs[0] : undefined);
      if (ref && !found.some(one => sameScenario(one, ref))) found.push(ref);
    }
    // One you have not tried yet, in the notes of its own challenge.
    if (home) {
      const challenge = known ?? home.name;
      for (const place of [path, text]) {
        for (const [code] of place.matchAll(SCENARIO_CODE)) {
          if (!found.some(one => one.code.toLowerCase() === code.toLowerCase())) found.push({ challenge, code });
        }
      }
    }
    return found;
  }
}

// ── Papers ──

/** The glossary's papers that are not on arXiv, by their address. */
const ELSEWHERE = new Map<string, Paper>();
for (const paper of GLOSSARY_PAPERS) if (!paper.id.startsWith('arxiv:') && !ELSEWHERE.has(plainLink(paper.link))) ELSEWHERE.set(plainLink(paper.link), paper);

function plainLink(link: string): string {
  return link.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/^[/.,;:!?*_]+|[/.,;:!?*_]+$/g, '');
}

/** Without the signs that Markdown makes bold, slanted and code with, and without quotes around it. */
function bare(text: string): string { return text.replaceAll('**', '').replaceAll('`', '').replace(/^[ \t*_"“”]+|[ \t*_"“”]+$/g, ''); }

/** The numbers of papers on arXiv in a text. `isCertain` gets where one stands and how long it is. */
function numbersIn(text: string, isCertain: (at: number, length: number) => boolean): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(PAPER_NUMBER)) {
    const date = Number(match[1]), id = match[0];
    // Since April 2007. A longer number since 2015, so anything else is a price or a measurement.
    if (date % 100 < 1 || date % 100 > 12 || date < 704 || date >= 4000 || (date >= 1501) !== (match[2].length === 5)) continue;
    if (isCertain(match.index, id.length) || glossaryPaper(`arxiv:${id}`)) found.push(id);
  }
  return found;
}

/** In the order they come. A bare number counts only where arXiv is named, or when the glossary has that paper. */
export function papersIn(text: string, path: string): Paper[] {
  const found: Paper[] = [], ids = new Set<string>();
  const add = (paper: Paper) => { if (!ids.has(paper.id)) { ids.add(paper.id); found.push(paper); } };
  const namesArXiv = /arxiv/i.test(text), titles = new Map<string, string>();
  for (const match of text.matchAll(MARKDOWN_LINK)) {
    const title = titleFrom(match[1]);
    if (title === null) continue;
    for (const id of numbersIn(match[2], () => true)) if (!titles.has(id)) titles.set(id, title);
  }
  const inText = numbersIn(text, (at, length) => {
    if (namesArXiv && length === 10) return true;
    const before = text.slice(Math.max(0, at - 40), at).toLowerCase();
    return ['arxiv', 'ar5iv', 'huggingface.co/papers'].some(words => before.includes(words));
  });
  // A file that is called after its number is that paper.
  for (const id of [...numbersIn(path.split('/').at(-1) ?? '', (_, length) => length === 10), ...inText]) {
    add(glossaryPaper(`arxiv:${id}`) ?? { id: `arxiv:${id}`, title: titles.get(id) ?? '', authors: '', year: 2000 + Number(id.slice(0, 2)), link: `https://arxiv.org/abs/${id}` });
  }
  for (const [address] of text.matchAll(ADDRESS)) {
    const paper = ELSEWHERE.get(plainLink(address));
    if (paper) add(paper);
  }
  return found;
}

/**
 * The text of a link, when it is a title: three words or more that begin with a capital, and not "see the paper here", a number,
 * or a list of authors.
 */
export function titleFrom(words: string): string | null {
  const title = bare(words), plain = title.toLowerCase();
  if (!/^[\p{Lu}\p{Lt}\p{N}]/u.test(title) || title.split(' ').filter(word => /\p{L}/u.test(word)).length < 3) return null;
  const isOther = ['et al', 'arxiv', 'http'].some(part => plain.includes(part)) || ['here', 'paper', 'pdf', 'link', 'source', 'preprint'].some(end => plain.endsWith(end));
  return isOther ? null : title;
}

/**
 * The id of a paper from the way somebody writes it down: its number on arXiv, a link, or the id itself. Null when it is none of
 * these.
 */
export function paperIdFrom(said: string): string | null {
  const text = said.trim();
  if (glossaryPaper(text)) return text;
  let isLink = false;
  try {
    const link = new URL(text);
    isLink = (link.protocol === 'http:' || link.protocol === 'https:') && link.hostname !== '';
  } catch { /* then it is no link */ }
  if (!isLink) return papersIn(`arxiv ${text}`, '').at(0)?.id ?? null;
  return papersIn(text, '').at(0)?.id ?? text;
}
