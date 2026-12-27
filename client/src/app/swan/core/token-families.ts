/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The markers and token numbers of the model families, from token-families.json, which was taken from each model's published
 *          files. Also reads the numbers out of a model's own tokenizer file, and gives ready-made pairs for Transform's Tags menu.
 *          Ported from TagBlocks.swift.
 * SRP/DRY check: Pass - data and reading it. The JSON file is an exact copy of Swan Singer's and is never edited by hand; the older
 *          flat tag list stays in dash-engine.js.
 */
import type { Answer, EngineTag } from '../contracts';
import data from './token-families.json';

export interface FamilyToken {
  text: string;
  id: number;
  /** False means the tokenizer turns even typed text into this token, whatever its special-token setting. */
  special: boolean;
}
/** Opening and closing markup. {name} and {id} are filled in from the block. */
export type MarkerPair = [open: string, close: string];

export interface TokenFamily {
  id: string; name: string; source: string; begin: string; note: string;
  /** Thinking, tool calls and the answer are messages of their own instead of parts of one turn. */
  separate: boolean;
  roles: Partial<Record<'system' | 'user' | 'assistant' | 'tool', MarkerPair>>;
  think?: MarkerPair; call?: MarkerPair; result?: MarkerPair;
  /** What this family writes at the start of an assistant turn that has no thinking in it. */
  noThink?: string;
  tokens: FamilyToken[];
}

// TypeScript reads a pair in a JSON file as a list of any length.
export const TOKEN_FAMILIES = data as unknown as readonly TokenFamily[];

interface FileEntry { id?: unknown; content?: unknown; special?: unknown; }

/**
 * The token list in a model's own tokenizer.json or tokenizer_config.json, for a fine-tuned model whose numbers differ from the
 * family's.
 */
export function tokensInFile(text: string): Answer<FamilyToken[]> {
  const nothing = { problem: "That file lists no special tokens. Choose the model's tokenizer.json or tokenizer_config.json." };
  let file: { added_tokens?: unknown; added_tokens_decoder?: unknown } | null;
  try { file = JSON.parse(text); } catch { return { problem: "That file is not valid JSON. Choose the model's tokenizer.json or tokenizer_config.json." }; }
  const listed = Array.isArray(file?.added_tokens) ? (file.added_tokens as FileEntry[]).map(entry => tokenOf(entry, entry?.id)) : [];
  const keyed = Object.entries((file?.added_tokens_decoder ?? {}) as Record<string, FileEntry>).map(([id, entry]) => tokenOf(entry, Number(id)));
  const found = [...listed, ...keyed].filter(token => token !== null).sort((one, other) => one.id - other.id);
  return found.length ? found : nothing;
}

function tokenOf(entry: FileEntry | null, id: unknown): FamilyToken | null {
  return typeof entry?.content === 'string' && Number.isInteger(id) ? { text: entry.content, id: id as number, special: entry.special === true } : null;
}

/** Ready-made pairs for the Tags menu on Transform. */
export function familySnippets(family: TokenFamily): EngineTag[] {
  const { roles, think, call, result } = family;
  const pairs: [string, MarkerPair | undefined][] = [
    ['system turn', roles.system], ['user turn', roles.user], ['assistant turn', roles.assistant], ['tool turn', roles.tool],
  ];
  const parts: [string, MarkerPair | undefined][] = [['thinking', think], ['tool call', call], ['tool result', result]];
  const snippet = (pair: MarkerPair) => pair.join('\n');
  const filled = (text: string) => text.replaceAll('{name}', 'read_file').replaceAll('{id}', 'call00001');
  return [
    ...pairs.flatMap(([label, pair]) => pair?.some(Boolean) ? [{ label, group: family.name, snippet: snippet(pair) }] : []),
    ...parts.flatMap(([label, pair]) => pair?.some(Boolean) ? [{ label, group: family.name, snippet: filled(snippet(pair)) }] : []),
  ];
}
