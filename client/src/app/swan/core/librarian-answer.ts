/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Reads what a model answered when it was asked to file a submission or a series: the filings for each of them and
 *          at most one proposed name. An answer may have thinking, talk or small mistakes around it and is still read. A
 *          refusal is no answer, and neither is one that names only things that are not in the library; both are reported
 *          and nothing is guessed. Ported from the second half of LibrarianQuestion.swift.
 * SRP/DRY check: Pass - the question itself is librarian-question.ts; what an answer may change is workbench-filing.ts's rule;
 *          what is beneath which technique is technique-outline.ts; JSON of the loose kind is librarian-json.ts.
 */
import type { Filing, LibraryTerm, Proposal } from '../contracts';
import { compareExactly } from './characters';
import { plainText } from './glossary-plain';
import { looseJson } from './librarian-json';
import { LIBRARIAN_CONTEXT, MOST_TECHNIQUES, SURE, type SubmissionText, offeredTerms, oneLine } from './librarian-question';
import { TechniqueOutline } from './technique-outline';
import { newFiling, newProposal } from './workbench-values';

/** Why an answer could not be used. The submission stays where it is, and nothing is guessed. Branch on `kind`. */
export interface LibrarianUnread { problem: string; kind: 'refused' | 'unclear' | 'empty'; }
export interface LibrarianRead { filings: Filing[]; proposals: Proposal[]; }

type Form = Record<string, unknown>;

/** No answer is longer than this; of a longer one the end is read. */
const LONGEST_ANSWER = 400_000;
/**
 * A small model can get stuck and write nothing but open brackets, each of which is followed to the end. Then the search stops
 * after this many characters were looked at, which takes well under a second. No real answer comes near that.
 */
const MOST_LOOKED = 30_000_000;
/** What some write into every box when they have nothing to say. */
const NOTHING = new Set(['', 'none', 'null', 'n/a', 'na', 'unknown']);
const THINKING_BEGINS = ['<think>', '<thinking>', '<thought>', '<reasoning>', '[THINK]', '<|channel|>analysis'];
const THINKING_ENDS = ['</think>', '</thinking>', '</thought>', '</reasoning>', '[/THINK]', '<|channel|>final'];
const REFUSALS = [
  "i can't", 'i cannot', 'i can not', "i won't", 'i will not', "i'm sorry", 'i am sorry', "i'm unable", 'i am unable', "i'm not able", 'i am not able', 'i apologi',
  'i must decline', 'i have to decline', 'i need to decline', 'i decline', 'not comfortable', "can't help", 'cannot help', "can't assist", 'cannot assist', 'unable to assist',
  'unable to help', 'against my guidelines', 'violates',
];
const BLOCKS = [
  'safeguard', 'usage polic', 'content polic', 'content_polic', 'content management polic', 'acceptable use', 'content filter', 'content_filter', 'prohibited_content',
  'prohibited content', 'safety filter', 'safety system', 'flagged',
];
const HONEST = /(can't|cannot|can not|unable to|not able to) (\w+ly )?(tell|say|determine|identify|find|see|decide|be sure)\b/g;

function isObject(value: unknown): value is Form { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function isBlank(text: string): boolean { return !/\S/.test(text); }
function textOf(value: unknown): string { return typeof value === 'string' ? value : ''; }

// ── The answer ──

/**
 * Finds the term somebody means, whichever way a model wrote it: its id, also without the part that all of them begin with, its
 * name, also with that part in front, another name for it, or a whole line copied from the list.
 */
class Names {
  private readonly ids = new Map<string, string>();
  private readonly names = new Map<string, string>();
  private readonly others = new Map<string, string>();

  constructor(terms: readonly Pick<LibraryTerm, 'id' | 'name' | 'aliases'>[]) {
    const add = (said: string, id: string, list: Map<string, string>) => {
      const plain = Names.plain(said);
      if (plain && !list.has(plain)) list.set(plain, id);
    };
    for (const one of terms) {
      add(one.id, one.id, this.ids);
      add(one.name, one.id, this.names);
      for (const other of one.aliases) add(other, one.id, this.others);
    }
  }

  /** Only its words, because a small model may write a name the way it writes an id, or an id with spaces. */
  private static plain(said: string): string { return plainText(said).split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' '); }

  find(said: string): string | null {
    const start = 'technique ';
    for (const part of [said, ...said.split('|')]) {
      const plain = Names.plain(part);
      const found = this.ids.get(plain) ?? this.ids.get(start + plain) ?? this.names.get(plain) ?? this.others.get(plain)
        ?? (plain.startsWith(start) ? this.names.get(plain.slice(start.length)) : undefined);
      if (found !== undefined) return found;
    }
    return null;
  }
}

/** The first of these keys that the model wrote at all, whatever stands there. */
function firstOf(one: Form, keys: string[]): unknown {
  for (const key of keys) if (one[key] !== undefined) return one[key];
  return undefined;
}

/**
 * What a model answered, as filings for each of these submissions and at most one proposed name. `terms` are the library's as it
 * is now and not as it was when the question went out: a name can have become a technique in the meantime. `name` is the
 * model's. No filing and no name is an answer too: it says that nothing fits. A LibrarianUnread when it refused, said nothing,
 * answered in no form that can be read, or named techniques of which the library knows none.
 */
export function readAnswer(answer: string, subjects: readonly SubmissionText[], terms: readonly LibraryTerm[], name: string): LibrarianRead | LibrarianUnread {
  if (isBlank(answer)) return { kind: 'empty', problem: `${name} gave an empty answer.` };
  const { form, talk } = formIn(answer);
  if (!form) {
    if (isBlank(talk)) return { kind: 'empty', problem: `${name} only thought aloud and never answered.` };
    if (isRefusal(talk)) return refusal(name, talk);
    return { kind: 'unclear', problem: `${name} did not answer in the form it was asked for: “${oneLine(talk, 160)}”` };
  }
  // Main and finer ones alike: the question asks for the first and allows the second. A rule may have proved one already, and you
  // may have hidden one. Those are not on offer, but a model that names one was understood.
  const offered = offeredTerms(terms, subjects).all, outline = new TechniqueOutline(offered), names = new Names(offered), everything = new Names(terms);
  const found = new Map<string, { sureness: number; why: string }>(), strange: string[] = [];
  let isUnderstood = false;
  for (const item of Array.isArray(form['techniques']) ? form['techniques'] : []) {
    const one: Form = isObject(item) ? item : { id: item }, named = firstOf(one, ['id', 'name']);
    const said = typeof named === 'string' ? named : typeof named === 'number' ? String(named) : typeof named === 'boolean' ? (named ? '1' : '0') : '';
    if (NOTHING.has(said.replace(/^[ \t]+|[ \t]+$/g, '').toLowerCase())) continue;
    const id = names.find(said);
    if (id === null) {
      if (everything.find(said) === null) strange.push(said); else isUnderstood = true;
      continue;
    }
    isUnderstood = true;
    const sureness = surenessOf(firstOf(one, ['sure', 'sureness', 'confidence']));
    // Not sure at all is a no.
    if (sureness > 0 && sureness > (found.get(id)?.sureness ?? 0)) found.set(id, { sureness, why: oneLine(textOf(one['why']), 240) });
  }
  // A finer one that is sure says all that its main one says. One that is not may turn out wrong, and then the main one stays.
  for (const [id, said] of [...found]) if (said.sureness >= SURE && outline.mainOf(id) !== id) found.delete(outline.mainOf(id));
  let proposal = proposalIn(form['new'], said => names.find(said));
  // A name for what the library has already is that term. It was not found on the list, so you decide. One that is not on offer,
  // because it is proved, hidden or no technique, must not get in a second time as a new one.
  if (proposal && everything.find(proposal.name) !== null) {
    const id = names.find(proposal.name);
    if (id !== null && !found.has(id)) found.set(id, { sureness: 0.5, why: oneLine(proposal.about, 240) });
    proposal = null;
    isUnderstood = true;
  }
  if (!found.size && !proposal) {
    if (isRefusal(talk, true)) return refusal(name, talk);
    // Made-up ids are no way to say that nothing fits. A server that cuts a long question at the front takes the list away.
    if (!isUnderstood && strange.length) {
      return {
        kind: 'unclear',
        problem: `${name} named techniques that are not in the library: “${oneLine(strange.join(', '), 160)}”. If it runs on a machine of your own, look whether it is loaded with a context of at least ${LIBRARIAN_CONTEXT.toLocaleString('en-US')} tokens.`,
      };
    }
  }

  const surest = [...found].sort(([oneId, one], [twoId, two]) => two.sureness - one.sureness || compareExactly(oneId, twoId)).slice(0, MOST_TECHNIQUES);
  const date = new Date().toISOString();
  const filings = subjects.flatMap(subject => surest.filter(([id]) => !subject.proven.has(id)).map(([id, said]) => newFiling(
    { kind: 'submission', id: subject.submission.id }, id, 'model', said.sureness >= SURE ? 'filed' : 'suggested', { name, sureness: said.sureness, why: said.why, date },
  )));
  // It was asked for a name only when nothing fits.
  if (!proposal || filings.some(one => one.state === 'filed')) return { filings, proposals: [] };
  const { about, parents } = proposal;
  return { filings, proposals: [newProposal(proposal.name, 'model', { about, parents, submissions: subjects.map(one => one.submission.id), byName: name })] };
}

function proposalIn(said: unknown, term: (said: string) => string | null): { name: string; about: string; parents: string[] } | null {
  const given = isObject(said) ? said['name'] : null;
  if (!isObject(said) || typeof given !== 'string') return null;
  const name = oneLine(given.replace(/^[\s"“”'.]+|[\s"“”'.]+$/g, ''), 60);
  // Or it was copied from the question.
  if (!/\p{L}/u.test(name) || NOTHING.has(name.toLowerCase()) || name.toLowerCase() === 'a short name') return null;
  const parents: string[] = [];
  for (const part of Array.isArray(said['made_of']) ? said['made_of'] : []) {
    const id = typeof part === 'string' ? term(part) : null;
    if (id !== null && !parents.includes(id)) parents.push(id);
  }
  return { name, about: oneLine(textOf(said['about']), 300), parents };
}

/**
 * From 0 to 1, also when it was said in percent or as a text. In the middle when it was not said. From 1 to 10 is the middle too:
 * whether an 8 means a lot out of ten or little out of a hundred cannot be told, and so it waits for you.
 */
export function surenessOf(said: unknown): number {
  const text = typeof said === 'string' ? said : null, isPercent = text?.includes('%') === true;
  let number = 0.5;
  if (typeof said === 'number' || typeof said === 'boolean') number = Number(said);
  else if (text !== null) {
    const digits = text.replace(/^[ %]+|[ %]+$/g, ''), read = digits === '' ? NaN : Number(digits);
    // A text that is no number says nothing. One that says "not a number" in so many words is not sure at all.
    number = Number.isNaN(read) ? (/^[+-]?nan$/i.test(digits) ? NaN : 0.5) : read;
  }
  if (Number.isNaN(number)) return 0;
  // A little over 1 is a slip in the sums.
  return Math.min(1, Math.max(0, isPercent || number > 10 ? number / 100 : number > 1.05 ? 0.5 : number));
}

function refusal(name: string, talk: string): LibrarianUnread { return { kind: 'refused', problem: `${name} refused to read it: “${oneLine(talk, 160)}”` }; }

/**
 * Only asked when nothing was found, so an ordinary sentence with these words in it is no harm. `besideForm` when there was a form
 * all the same: then "I'm sorry, I cannot tell which" is what the question allows, and no refusal.
 */
export function isRefusal(talk: string, besideForm = false): boolean {
  let start = talk.slice(0, 600).toLowerCase().replaceAll('’', "'");
  if (besideForm) {
    const without = start.replace(HONEST, '');
    if (without !== start) start = without.replace(/i('m| am) sorry|i apologi/g, '');
  }
  return (!besideForm && isBlocked(start)) || REFUSALS.some(words => start.includes(words));
}

/**
 * What a company says when its own safeguards stopped a text before or while its model read it. That comes in place of an answer
 * or as an error.
 */
export function isBlocked(said: string): boolean {
  const plain = said.toLowerCase();
  return BLOCKS.some(words => plain.includes(words));
}

// ── Finding the form in an answer ──

/**
 * The last piece of JSON that has what was asked for, and what was said around it without the thinking. A draft inside the
 * thinking is not the answer. The sign that ends the thinking can also stand inside the JSON, as part of a reason, and is not
 * taken for one there.
 */
export function formIn(answer: string): { form: Form | null; talk: string } {
  const text = answer.length > LONGEST_ANSWER ? answer.slice(-LONGEST_ANSWER) : answer, looked = { count: 0 };
  let last: { form: Form; from: number; to: number } | null = null;
  for (let at = 0; at < text.length && looked.count < MOST_LOOKED;) {
    const first = text.charCodeAt(at), piece = first === 0x7B || first === 0x5B ? pieceAt(text, at, looked) : null;
    const read = piece && looseJson(piece.text), form = read ? formOf(read.value) : null;
    if (!piece || !form) { at++; continue; }
    last = { form, from: at, to: piece.end };
    at = piece.end;
  }
  if (!last) return { form: null, talk: spoken(text).text };
  const before = spoken(text.slice(0, last.from)), after = text.slice(last.to);
  if (signsIn(THINKING_ENDS, after).length) return { form: null, talk: spoken(after).text };
  return before.isThinking ? { form: null, talk: before.text } : { form: last.form, talk: before.text + spoken(after).text };
}

/** What is left of a stretch when its thinking is taken out, and whether it ends in the middle of thinking. */
function spoken(text: string): { text: string; isThinking: boolean } {
  const ends = signsIn(THINKING_ENDS, text), rest = ends.length ? text.slice(Math.max(...ends.map(one => one.to))) : text;
  const begins = signsIn(THINKING_BEGINS, rest, true);
  return begins.length ? { text: rest.slice(0, Math.min(...begins.map(one => one.from))), isThinking: true } : { text: rest, isThinking: false };
}

const isLineBreak = (one: string) => /[\n\r\u000B\u000C\u0085\u2028\u2029]/.test(one);

/**
 * Where these signs stand in a text. Many of the texts to sort forge such signs, and a model writes about that: one right after an
 * opening quotation mark is only quoted. With `atStart` one in angle brackets has to begin its line too, as it does when a model
 * really begins to think.
 */
function signsIn(marks: string[], text: string, atStart = false): { from: number; to: number }[] {
  return marks.flatMap(mark => {
    const found: { from: number; to: number }[] = [];
    for (const hit of text.matchAll(new RegExp(mark.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'))) {
      const from = hit.index, last = from - 1;
      const quoted = last >= 0 && '"\'`“‘«'.includes(text[last]);
      const isQuoted = quoted && (last === 0 || /[\s([]/.test(text[last - 1]));
      // Only spaces between the beginning of its line and the sign.
      let line = last;
      while (line >= 0 && /\s/.test(text[line]) && !isLineBreak(text[line])) line--;
      const begins = !atStart || mark.startsWith('<|') || line < 0 || isLineBreak(text[line]);
      if (!isQuoted && begins) found.push({ from, to: from + hit[0].length });
    }
    return found;
  });
}

/** The whole form, or only the list that belongs in it. Null for any other JSON. */
function formOf(read: unknown): Form | null {
  if (isObject(read)) return Array.isArray(read['techniques']) || isObject(read['new']) ? read : null;
  return Array.isArray(read) && read.length > 0 && read.every(one => isObject(one) && typeof one['id'] === 'string') ? { techniques: read } : null;
}

/**
 * From a bracket to the one that closes it, brackets inside texts left aside. A line break inside a text, which JSON does not
 * allow and small models write, becomes a space. Null when it is never closed.
 */
function pieceAt(text: string, start: number, looked: { count: number }): { text: string; end: number } | null {
  const open: number[] = [], breaks: number[] = [];
  let isText = false, isEscaped = false;
  for (let at = start; at < text.length; at++) {
    const one = text.charCodeAt(at);
    looked.count++;
    if (isText) {
      if (one < 0x20) breaks.push(at);
      if (isEscaped) isEscaped = false; else if (one === 0x5C) isEscaped = true; else if (one === 0x22) isText = false;
      continue;
    }
    if (one === 0x22) isText = true;
    else if (one === 0x7B || one === 0x5B) open.push(one);
    else if (one === 0x7D || one === 0x5D) {
      if (open.pop() !== (one === 0x7D ? 0x7B : 0x5B)) return null;
      if (open.length) continue;
      let piece = text.slice(start, at + 1);
      if (breaks.length) {
        const signs = piece.split('');
        for (const place of breaks) signs[place - start] = ' ';
        piece = signs.join('');
      }
      return { text: piece, end: at + 1 };
    }
  }
  return null;
}
