/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: Builds text out of nested blocks for one model family. Speaker markers and trained tags come from the family, calls and
 *          results that follow each other are grouped as in its published template, and the result keeps real tokens apart from
 *          ordinary text that only looks like them. First ported from TagBuilder in TagBlocks.swift.
 * SRP/DRY check: Pass - blocks to pieces. The markers are data in token-families.json, turns are laid out by tag-turns.ts, ids come
 *          from tag-calls.ts, tool inputs from tag-inputs.ts. The requests for an API are tag-claude.ts, tag-openai.ts and tag-gemini.ts.
 */
import { utf8Length } from './characters';
import { objectIn } from './json-text';
import { callNumbers } from './tag-calls';
import { inputPieces } from './tag-inputs';
import { TAG_KINDS, type TagBlock, type TagKind } from './tag-kinds';
import { type LaidBlock, laidOut, systemFirst } from './tag-turns';
import type { FamilyToken, MarkerPair, TokenFamily } from './token-families';

/** `token` is set when this piece is one real token of the family. */
export interface TagPiece { text: string; token?: number; }
export interface TagOutput {
  pieces: TagPiece[];
  text: string;
  tokenCount: number;
  /** By block id: roughly how many tokens lie between its opening marker and the end, at four characters a token. */
  distance: Map<string, number>;
}

/** An empty piece with `start` marks where a block begins, however its text is changed or moved around it. */
interface Piece extends TagPiece { start?: string; }

/** A real token counts as much as four characters of text. */
const TOKEN_LENGTH = 4;
const NUMBER_WIDTH = 6;
/** Tags that end without a line break: whatever follows starts on a line of its own, also outside a turn. */
const OPEN_ENDED: readonly TagKind[] = ['codexContext', 'backgroundResult', 'agyRequest', 'agyMetadata', 'agySettings', 'agySystem', 'agyEphemeral'];
const AGY_TAGS: Partial<Record<TagKind, string>> = {
  agyRequest: 'USER_REQUEST', agyMetadata: 'ADDITIONAL_METADATA', agySettings: 'USER_SETTINGS_CHANGE', agySystem: 'SYSTEM_MESSAGE', agyEphemeral: 'EPHEMERAL_MESSAGE',
};
/** What Antigravity writes once before messages of one kind. It follows the tag above it on the same line. */
const AGY_NOTICES: Partial<Record<TagKind, string>> = {
  agySystem: 'The following is a <SYSTEM_MESSAGE> not actually sent by the user. It is provided by the system as important information to pay attention to.',
  agyEphemeral: 'The following is an <EPHEMERAL_MESSAGE> not actually sent by the user. It is provided by the system as a set of reminders and general important information to pay attention to. Do NOT respond to this message, just act accordingly.',
};

const isPlain = (piece: TagPiece) => piece.token === undefined;
const lengthOf = (piece: TagPiece) => isPlain(piece) ? utf8Length(piece.text) : TOKEN_LENGTH;
const joined = (pieces: TagPiece[]) => pieces.map(piece => piece.text).join('');
/** The same characters without any real token. */
const asTyped = (pieces: Piece[]): Piece[] => pieces.map(({ text, start }) => ({ text, start }));
const isAlike = (one: TagBlock, other: TagBlock | undefined) => one.kind === other?.kind && one.typed === other.typed;
/** Plain text without a word in it. It must not part what stands around it. */
const isNothing = (block: LaidBlock): boolean => block.kind === 'text' && !block.text && block.children.every(isNothing);
const isReal = (block: TagBlock, kind: TagKind) => block.kind === kind && !block.typed;

export class TagBuilder {
  private readonly ids: Map<string, number>;
  private readonly longestFirst: string[];
  /** The number of each call and result in the tree that is being built. */
  private numbers = new Map<string, number>();

  constructor(readonly family: TokenFamily) {
    this.ids = new Map([...family.tokens].reverse().map(token => [token.text, token.id]));   // of two with one text, the first counts
    this.longestFirst = [...this.ids.keys()].filter(Boolean).sort((one, other) => utf8Length(other) - utf8Length(one));
  }

  build(blocks: TagBlock[]): TagOutput {
    this.numbers = callNumbers(blocks);
    const out = [...this.markup(this.family.begin), ...this.inOrder(systemFirst(blocks, this.family), null)], pieces = merged(out);
    return { pieces, text: joined(pieces), tokenCount: pieces.filter(piece => !isPlain(piece)).length, distance: distances(out) };
  }

  /** Words and the blocks after them as they stand inside a turn, without what the family writes at the start of a conversation. */
  textInside(text: string, blocks: TagBlock[]): string {
    this.numbers = callNumbers(blocks);
    return joined(this.inOrder(blocks, text));
  }

  /**
   * The pieces as one line of JSON: numbers for real tokens, text for everything else. `markers` is the family's own list, because
   * a model file's list also holds plain things such as blank lines.
   */
  training(output: TagOutput, markers: readonly FamilyToken[]): string {
    const { name, source } = this.family;
    return JSON.stringify({ family: name, markers: markers.map(token => token.text), pieces: output.pieces, tokenizer: source }) + '\n';
  }

  // ── Blocks ──

  /** Blocks one after the other. `text` is what their parent says before them, or null at the top, where there is no parent. */
  private inOrder(blocks: readonly LaidBlock[], text: string | null): Piece[] {
    const out: Piece[] = text ? [{ text }] : [];
    const laid = laidOut(blocks, this.family), counting = laid.filter(block => !isNothing(block));
    for (const block of laid) {
      const at = counting.indexOf(block), before = at > 0 ? counting[at - 1] : undefined, after = at === -1 ? undefined : counting[at + 1];
      if (this.needsLine(block, before, out, text !== null)) out.push({ text: '\n' });
      const between = this.between(block, before, !!text);
      out.push(...(block.typed ? asTyped(between) : between), { text: '', start: block.id });
      const made = [...this.opening(block, before), ...this.written(block), ...this.closing(block, after)];
      out.push(...(block.typed ? asTyped(made) : made));
    }
    return out;
  }

  /** A child of content starts on its own line, so a heading or a quote is really read as one. */
  private needsLine(block: LaidBlock, before: LaidBlock | undefined, out: Piece[], isInside: boolean): boolean {
    if (block.joined || isNothing(block) || TAG_KINDS[block.kind].layer < 3 || !(isInside || before && OPEN_ENDED.includes(before.kind))) return false;
    if (AGY_NOTICES[block.kind] && before && AGY_TAGS[before.kind] && before.kind !== block.kind) return false;
    let last = out.length - 1;
    while (last >= 0 && !out[last].text) last--;
    return last >= 0 && isPlain(out[last]) && !out[last].text.endsWith('\n');
  }

  /** What the family puts between words and a call, two calls, or two results. */
  private between(block: LaidBlock, before: LaidBlock | undefined, hasText: boolean): Piece[] {
    const { callLead = '', callGap = '', resultGap = '' } = this.family;
    if (block.kind === 'result') return isAlike(block, before) ? this.markup(resultGap) : [];
    if (block.kind !== 'call') return [];
    if (isAlike(block, before)) return this.markup(callGap);
    return (before ? TAG_KINDS[before.kind].layer > 2 : hasText) ? this.markup(callLead) : [];
  }

  /** What stands once before all blocks of a kind that follow each other. */
  private opening(block: LaidBlock, before: LaidBlock | undefined): Piece[] {
    if (isAlike(block, before)) return [];
    const notice = AGY_NOTICES[block.kind];
    return notice ? [{ text: `${notice}\n\n` }] : block.kind === 'call' ? this.markup(this.family.calls?.[0] ?? '') : [];
  }

  private closing(block: LaidBlock, after: LaidBlock | undefined): Piece[] {
    return block.kind === 'call' && !isAlike(block, after) ? this.markup(this.family.calls?.[1] ?? '') : [];
  }

  private written(block: LaidBlock): Piece[] {
    return this.family.separate && isReal(block, 'assistant') ? this.separated(block) : this.wrap(block, this.inOrder(block.children, block.text));
  }

  /** The OpenAI open models: each thought, call and answer is a whole message, and words before a call are on another channel. */
  private separated(block: LaidBlock): Piece[] {
    const out: Piece[] = [], lastCall = block.children.map(child => isReal(child, 'call')).lastIndexOf(true);
    let text = block.text, words: LaidBlock[] = [];
    const finish = (pair?: MarkerPair) => {
      const inside = this.inOrder(words, text);
      if (!joined(inside)) out.push(...inside);
      else out.push(...(pair ? [...this.markup(pair[0]), ...inside, ...this.markup(pair[1])] : this.wrap(block, inside)));
      text = '';
      words = [];
    };
    for (const [index, child] of block.children.entries()) {
      if (!isReal(child, 'think') && !isReal(child, 'call')) { words.push(child); continue; }
      finish(index <= lastCall ? this.family.preamble : undefined);
      out.push(...this.inOrder([child], ''));
    }
    finish();
    return joined(out) ? out : this.wrap(block, out);
  }

  private wrap(block: LaidBlock, inside: Piece[]): Piece[] {
    const { name } = block, { roles, think, call, result, noThink } = this.family;
    const around = (open: string, close: string): Piece[] => [{ text: open }, ...inside, { text: close }];
    const own = (pair: MarkerPair | undefined, plain: string, held = inside): Piece[] => pair
      ? [...this.markup(pair[0], block), ...held, ...this.markup(pair[1], block)]
      : around(`<${plain}>\n`, `\n</${plain}>\n`);   // this family was not trained on one
    switch (block.kind) {
      case 'assistant': {
        const thinks = block.children.some(child => isReal(child, 'think'));
        return own(roles.assistant && [block.goesOn ? '' : roles.assistant[0] + (thinks ? '' : noThink ?? ''), roles.assistant[1]], 'assistant');
      }
      case 'system':
      case 'user':
      case 'tool': return own(roles[block.kind], block.kind);
      case 'think': return own(think, 'think');
      case 'call': {
        const input = this.inputOf(inside);
        // Tags that hold nothing leave no empty line.
        return own(call && this.family.inputs && !joined(input) ? [call[0], call[1].replace(/^\n/, '')] : call, 'tool_call', input);
      }
      case 'result': return own(result, 'tool_response');
      case 'reminder': return around('<system-reminder>\n', '\n</system-reminder>\n');
      case 'document': return around(`<document>\n<source>${name}</source>\n<document_content>\n`, '\n</document_content>\n</document>\n');
      case 'email': return around(`<email from="${name}">\n`, '\n</email>\n');
      case 'truncated': return around('', `\n[output truncated: ${name} more lines]\n`);
      case 'custom':
      // Attributes belong only in the opening tag.
      case 'html': return around(`<${name}>\n`, `\n</${name.split(' ').find(Boolean) ?? ''}>\n`);
      case 'codexContext': return around('<environment_context>\n', '\n</environment_context>');
      case 'backgroundResult': return around(`<background-result ${name}>\n`, '\n</background-result>');
      case 'agyRequest':
      case 'agyMetadata':
      case 'agySettings':
      case 'agySystem':
      case 'agyEphemeral': return around(`<${AGY_TAGS[block.kind]}>\n${block.kind === 'agySystem' ? `[Message] ${name} content=` : ''}`, `\n</${AGY_TAGS[block.kind]}>`);
      case 'text': return inside;
      case 'heading': return around(`# ${name}\n\n`, '\n');
      case 'yaml': return around(`---\n${name}\n---\n\n`, '');
      case 'mail': return around(`From: ${name}\n\n`, '\n');
      case 'fence': {
        // Longer than any fence inside, or the inner one would end it.
        const longest = Math.max(0, ...(joined(inside).match(/`+/g) ?? []).map(run => run.length)), fence = '`'.repeat(Math.max(3, longest + 1));
        return around(`${fence}${name}\n`, `\n${fence}\n`);
      }
      case 'json': return [
        { text: `{${JSON.stringify(name)}: "` },
        ...inside.map(piece => isPlain(piece) ? { ...piece, text: JSON.stringify(piece.text).slice(1, -1) } : piece),
        { text: '"}' },
      ];
      case 'quote': return inLines(inside, () => '> ');
      case 'numbered': {
        // A slice from the middle of a file keeps the file's own numbers.
        const first = /^\s*\d+\s*$/.test(name) ? Math.max(1, Number(name)) : 1;
        return inLines(inside, line => `${String(line + first - 1).padStart(NUMBER_WIDTH)}\t`);
      }
    }
  }

  /**
   * A JSON object in the family's own form, and an empty one for a call without any input. Anything else, also tags written by hand,
   * stays as it is, but Gemma's braces stand around every input.
   */
  private inputOf(inside: Piece[]): Piece[] {
    const { inputs, call } = this.family, text = joined(inside), starts = inside.filter(piece => piece.start !== undefined).map(({ start }) => ({ text: '', start }));
    if (!text.trim()) return inputs?.form === 'tags' || !call?.some(Boolean) ? starts : [...starts, { text: '{}' }];
    const input = inputs && inside.every(isPlain) ? objectIn(text) : null;
    if (inputs && input) return [...starts, ...inputPieces(input, inputs, (template, key) => this.markup(template, undefined, key))];
    return inputs?.form !== 'bare' || /^\s*\{[^]*\}\s*$/.test(text) ? inside : [{ text: '{' }, ...inside, { text: '}' }];
  }

  /**
   * Splits a family's own markup into real tokens and the text between them. Only ever used on markup from the data file: what you
   * type stays text even when it looks the same.
   */
  private markup(template: string, block?: LaidBlock, key = ''): TagPiece[] {
    const number = this.numbers.get(block?.id ?? '') ?? 0;
    // Nine letters and digits, which Mistral insists on.
    const values: Record<string, string> = { name: block?.name ?? '', id: `call${String(number + 1).padStart(5, '0')}`, index: String(number), key };
    const out: TagPiece[] = [];
    let plain = '', at = 0;
    while (at < template.length) {
      const token = this.longestFirst.find(one => template.startsWith(one, at));
      if (token) {
        if (plain) out.push({ text: plain });
        plain = '';
        out.push({ text: token, token: this.ids.get(token) });
        at += token.length;
        continue;
      }
      const hole = /^\{(name|id|index|key)\}/.exec(template.slice(at, at + 7));
      plain += hole ? values[hole[1]] : template[at];
      at += hole ? hole[0].length : 1;
    }
    return plain ? [...out, { text: plain }] : out;
  }
}

/** Puts something in front of every line without touching the real tokens in between. */
function inLines(pieces: Piece[], mark: (line: number) => string): Piece[] {
  const out: Piece[] = [];
  let number = 0, isFresh = true;
  for (const piece of pieces) {
    if (!isPlain(piece)) {
      if (isFresh) out.push({ text: mark(++number) });
      isFresh = false;
      out.push(piece);
      continue;
    }
    let text = '';
    for (const line of piece.text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
      text += (isFresh ? mark(++number) : '') + line;
      isFresh = line.endsWith('\n');
    }
    out.push({ ...piece, text });
  }
  return isFresh ? out : [...out, { text: '\n' }];
}

function merged(pieces: Piece[]): TagPiece[] {
  const out: TagPiece[] = [];
  for (const { text, token } of pieces) {
    const last = out.at(-1);
    if (!text) continue;
    if (token !== undefined) out.push({ text, token });
    else if (last && isPlain(last)) last.text += text;
    else out.push({ text });
  }
  return out;
}

function distances(pieces: Piece[]): Map<string, number> {
  const found = new Map<string, number>();
  let left = 0;
  // From the end, so of two marks for one block, a turn and the result it is, the outer one counts.
  for (const piece of [...pieces].reverse()) {
    left += lengthOf(piece);
    if (piece.start !== undefined) found.set(piece.start, Math.floor(left / TOKEN_LENGTH));
  }
  return found;
}
