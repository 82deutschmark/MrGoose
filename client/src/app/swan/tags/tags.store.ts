/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The blocks on Tags, the model family whose markers they get, and the finished text, which is worked out again after
 *          every change. Blocks and family stay between launches. Also reads the token list of a model of the operator's own
 *          and saves the pieces for training. Ported from TagsModel in TagsView.swift.
 * SRP/DRY check: Pass - state and files. Blocks to text is core/tag-builder.ts and core/tag-claude.ts, changing the tree is
 *          block-tree.ts, laying out an attempt is core/past-blocks.ts.
 */
import { Injectable, computed, inject, signal } from '@angular/core';
import type { Answer, PastInHand, TextScreen } from '../contracts';
import { blocksOfAttempt } from '../core/past-blocks';
import { TagBuilder, type TagOutput } from '../core/tag-builder';
import { claudeRequest } from '../core/tag-claude';
import { tagExamples } from '../core/tag-examples';
import { type TagBlock, type TagKind, freshTagBlock, tagBlock } from '../core/tag-kinds';
import { type FamilyToken, TOKEN_FAMILIES, type TokenFamily, tokensInFile } from '../core/token-families';
import { SWAN_BRIDGE } from '../desk/tokens';
import { kept } from '../kit/kept';
import { addedInside, changed, isBlockTree, isEmptyBlock, moved, removed, rowsOf, wrapped } from './block-tree';

/** Not a family: Claude's markers are not public, so its API format is shown instead. */
export const CLAUDE = 'claude';
const CLAUDE_NOTE = "Anthropic does not publish Claude's own markers. Tool results arrive inside a user turn, so the user's words and a stranger's text share one role. Markers typed inside content use Qwen's style.";
const JSON_FILES = [{ name: 'JSON', extensions: ['json'] }];

@Injectable({ providedIn: 'root' })
export class TagsStore implements TextScreen {
  private readonly files = inject(SWAN_BRIDGE).files;

  private readonly tree = kept<TagBlock[]>('tags.blocks', []);
  private readonly familyId = kept('tags.family', 'qwen3');
  /** The blocks as a past attempt or the first example put them there, to tell them from the operator's own. */
  private readonly pulled = kept<TagBlock[] | null>('tags.pulled', null);
  /** Token list read from a model's own file, used in place of the family's. Not kept. */
  private readonly own = signal<{ folder: string; tokens: FamilyToken[] } | null>(null);
  private readonly shownProblem = signal<string | null>(null);

  readonly blocks = computed(() => this.tree());
  readonly rows = computed(() => rowsOf(this.tree()));
  readonly chosen = computed(() => this.familyId());
  readonly isClaude = computed(() => this.familyId() === CLAUDE);
  readonly problem = this.shownProblem.asReadonly();

  private readonly listed = computed(() => TOKEN_FAMILIES.find(family => family.id === this.familyId()) ?? null);
  /** null for the Claude API. */
  readonly family = computed<TokenFamily | null>(() => {
    const family = this.listed(), own = this.own();
    return family && own ? { ...family, tokens: own.tokens } : family;
  });
  readonly note = computed(() => (this.isClaude() ? CLAUDE_NOTE : this.listed()?.note ?? ''));
  readonly tokenSource = computed(() => this.own()?.folder ?? this.family()?.source ?? '');
  readonly hasOwnTokens = computed(() => this.own() !== null);

  private readonly builder = computed(() => new TagBuilder(this.family() ?? TOKEN_FAMILIES[0]));
  readonly output = computed<TagOutput>(() => {
    if (!this.isClaude()) return this.builder().build(this.tree());
    const text = claudeRequest(this.tree(), this.builder());
    return { pieces: [{ text }], text, tokenCount: 0, distance: new Map() };
  });

  constructor() {
    if (this.tree.wasSaved() && isBlockTree(this.tree())) return;
    // The example on a first launch was not typed by anybody, so a past attempt may replace it.
    this.layOut(tagExamples()[1].blocks);
  }

  // ── TextScreen ──

  readonly pullsByItself = true;
  readonly currentText = null;
  readonly isUntouched = computed(() => (this.tree().every(isEmptyBlock) ? this.tree().length < 2 : JSON.stringify(this.tree()) === JSON.stringify(this.pulled())));

  /** Fills the only block when it is empty, and otherwise adds one of plain text at the end. */
  takeText(text: string): void {
    const [first, ...others] = this.tree();
    if (first && !others.length && isEmptyBlock(first)) this.change(first.id, { text });
    else this.tree.set([...this.tree(), tagBlock('text', { text })]);
  }

  /** Replaces what the last attempt put here, and never anything the operator changed: then the new one goes after it. */
  takePast(past: PastInHand): void {
    const blocks = blocksOfAttempt(past.detail);
    if (this.isUntouched()) this.layOut(blocks); else this.tree.set([...this.tree(), ...blocks]);
  }

  private layOut(blocks: TagBlock[]): void {
    this.tree.set(blocks);
    this.pulled.set(blocks);
  }

  // ── Editing ──

  replaceAll(blocks: TagBlock[]): void { this.tree.set(blocks); }
  add(kind: TagKind): void { this.tree.set([...this.tree(), freshTagBlock(kind)]); }
  addInside(id: string, kind: TagKind): void { this.tree.set(addedInside(this.tree(), id, kind)); }
  change(id: string, change: Partial<Pick<TagBlock, 'name' | 'text' | 'typed'>>): void { this.tree.set(changed(this.tree(), id, change)); }
  remove(id: string): void { this.tree.set(removed(this.tree(), id)); }
  move(id: string, step: 1 | -1): void { this.tree.set(moved(this.tree(), id, step)); }
  wrap(id: string, kind: TagKind): void { this.tree.set(wrapped(this.tree(), id, kind)); }

  // ── The family and its tokens ──

  chooseFamily(id: string): void {
    this.familyId.set(id);
    this.own.set(null);
  }

  say(problem: string | null): void { this.shownProblem.set(problem); }

  async readTokens(): Promise<void> {
    const family = this.familyId();
    const chosen = await this.files.choose({ title: "Choose your model's tokenizer.json or tokenizer_config.json", what: 'file', kinds: JSON_FILES });
    if ('problem' in chosen) { this.say(chosen.problem); return; }
    const [file] = chosen.files;
    if (!file) return;
    const read = await this.files.readText(file.path);
    const tokens: Answer<FamilyToken[]> = 'problem' in read ? read : tokensInFile(read.text.replace(/^\uFEFF/, ''));
    if ('problem' in tokens) { this.say(tokens.problem); return; }
    // The list belongs to the family that was chosen when it was asked for.
    if (this.familyId() !== family) return;
    this.own.set({ folder: folderOf(file.path) || file.name, tokens });
    this.say(null);
  }

  forgetTokens(): void { this.own.set(null); }

  async saveForTraining(): Promise<void> {
    const family = this.family(), markers = this.listed()?.tokens ?? [];
    if (!family) return;
    const text = this.builder().training(this.output(), markers);
    const answer = await this.files.saveText({ title: 'Save for Training', name: `tags-${family.id}.json`, text, kinds: JSON_FILES });
    if ('problem' in answer) this.say(answer.problem);
  }
}

/** The name of the folder a file is in, which is usually the model's name. */
function folderOf(path: string): string { return path.split(/[\\/]/).at(-2) ?? ''; }
