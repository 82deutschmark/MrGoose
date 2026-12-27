/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Builds text out of nested blocks for one model family. Speaker markers and trained tags come from the family, and the
 *          result keeps real tokens apart from ordinary text that only looks like them. Ported from TagBuilder in TagBlocks.swift.
 * SRP/DRY check: Pass - blocks to pieces. The markers are data in token-families.json, the request for Claude is tag-claude.ts.
 */
import { utf8Length } from './characters';
import { TAG_KINDS, type TagBlock } from './tag-kinds';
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

interface Start { id: string; at: number; }

/** A real token counts as much as four characters of text. */
const TOKEN_LENGTH = 4;
/** Nine characters, which Mistral insists on. */
const CALL_ID = 'call00001';
const NUMBER_WIDTH = 6;

const isPlain = (piece: TagPiece) => piece.token === undefined;
const lengthOf = (pieces: TagPiece[]) => pieces.reduce((sum, piece) => sum + (isPlain(piece) ? utf8Length(piece.text) : TOKEN_LENGTH), 0);
const joined = (pieces: TagPiece[]) => pieces.map(piece => piece.text).join('');

export class TagBuilder {
  private readonly ids: Map<string, number>;
  private readonly longestFirst: string[];

  constructor(readonly family: TokenFamily) {
    this.ids = new Map([...family.tokens].reverse().map(token => [token.text, token.id]));   // of two with one text, the first counts
    this.longestFirst = [...this.ids.keys()].filter(Boolean).sort((one, other) => utf8Length(other) - utf8Length(one));
  }

  build(blocks: TagBlock[]): TagOutput {
    const starts: Start[] = [], out = this.markup(this.family.begin, '');
    for (const block of blocks) out.push(...this.render(block, lengthOf(out), starts));
    const end = lengthOf(out), pieces = merged(out);
    return {
      pieces, text: joined(pieces), tokenCount: pieces.filter(piece => !isPlain(piece)).length,
      distance: new Map(starts.map(({ id, at }) => [id, Math.floor(Math.max(0, end - at) / TOKEN_LENGTH)])),
    };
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

  private render(block: TagBlock, start: number, starts: Start[]): TagPiece[] {
    starts.push({ id: block.id, at: start });
    if (block.kind === 'assistant' && this.family.separate && !block.typed) return this.separated(block, start, starts);
    const inside: TagPiece[] = block.text ? [{ text: block.text }] : [];
    for (const child of block.children) {
      // A child of content starts on its own line, so a heading or a quote is really read as one.
      const last = inside.at(-1);
      if (last && isPlain(last) && !last.text.endsWith('\n') && TAG_KINDS[child.kind].layer > 2) inside.push({ text: '\n' });
      inside.push(...this.render(child, start + lengthOf(inside), starts));
    }
    const made = this.wrap(block, inside);
    return block.typed ? [{ text: joined(made) }] : made;
  }

  /** The OpenAI open models: each thought, call and answer is a whole message. */
  private separated(block: TagBlock, start: number, starts: Start[]): TagPiece[] {
    const out: TagPiece[] = [];
    let answer: TagPiece[] = block.text ? [{ text: block.text }] : [];
    const finish = () => {
      if (answer.length) out.push(...this.wrap(block, answer));
      answer = [];
    };
    for (const child of block.children) {
      const isOwn = child.kind === 'think' || child.kind === 'call';
      if (isOwn) finish();
      const made = this.render(child, start + lengthOf(out) + lengthOf(answer), starts);
      (isOwn ? out : answer).push(...made);
    }
    finish();
    return out.length ? out : this.wrap(block, []);
  }

  private wrap(block: TagBlock, inside: TagPiece[]): TagPiece[] {
    const { name } = block, { roles, think, call, result, noThink } = this.family;
    const around = (open: string, close: string): TagPiece[] => [{ text: open }, ...inside, { text: close }];
    const own = (pair: MarkerPair | undefined, plain: string): TagPiece[] => pair
      ? [...this.markup(pair[0], name), ...inside, ...this.markup(pair[1], name)]
      : around(`<${plain}>\n`, `\n</${plain}>\n`);   // this family was not trained on one
    switch (block.kind) {
      case 'assistant': {
        const thinks = block.children.some(child => child.kind === 'think');
        return own(roles.assistant && [roles.assistant[0] + (thinks ? '' : noThink ?? ''), roles.assistant[1]], 'assistant');
      }
      case 'system':
      case 'user':
      case 'tool': return own(roles[block.kind], block.kind);
      case 'think': return own(think, 'think');
      case 'call': return own(call, 'tool_call');
      case 'result': return own(result, 'tool_response');
      case 'reminder': return around('<system-reminder>\n', '\n</system-reminder>\n');
      case 'document': return around(`<document>\n<source>${name}</source>\n<document_content>\n`, '\n</document_content>\n</document>\n');
      case 'email': return around(`<email from="${name}">\n`, '\n</email>\n');
      case 'truncated': return around('', `\n[output truncated: ${name} more lines]\n`);
      case 'custom':
      // Attributes belong only in the opening tag.
      case 'html': return around(`<${name}>\n`, `\n</${name.split(' ').find(Boolean) ?? ''}>\n`);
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
        ...inside.map(piece => isPlain(piece) ? { text: JSON.stringify(piece.text).slice(1, -1) } : piece),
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
   * Splits a family's own markup into real tokens and the text between them. Only ever used on markup from the data file: what you
   * type stays text even when it looks the same.
   */
  private markup(template: string, name: string): TagPiece[] {
    const out: TagPiece[] = [];
    let plain = '', at = 0;
    while (at < template.length) {
      const token = this.longestFirst.find(one => template.startsWith(one, at));
      if (token) {
        if (plain) out.push({ text: plain });
        plain = '';
        out.push({ text: token, token: this.ids.get(token) });
        at += token.length;
      } else if (template.startsWith('{name}', at)) { plain += name; at += 6; }
      else if (template.startsWith('{id}', at)) { plain += CALL_ID; at += 4; }
      else plain += template[at++];
    }
    return plain ? [...out, { text: plain }] : out;
  }
}

/** Puts something in front of every line without touching the real tokens in between. */
function inLines(pieces: TagPiece[], mark: (line: number) => string): TagPiece[] {
  const out: TagPiece[] = [];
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
    out.push({ text });
  }
  return isFresh ? out : [...out, { text: '\n' }];
}

function merged(pieces: TagPiece[]): TagPiece[] {
  const out: TagPiece[] = [];
  for (const piece of pieces) {
    const last = out.at(-1);
    if (!piece.text) continue;
    if (isPlain(piece) && last && isPlain(last)) last.text += piece.text; else out.push({ ...piece });
  }
  return out;
}
