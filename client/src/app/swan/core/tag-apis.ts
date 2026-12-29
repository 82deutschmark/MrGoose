/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: The API formats the Tags screen offers beside the model families, for companies that do not publish their models' own
 *          markers. An id is kept between launches, so it never changes.
 * SRP/DRY check: Pass - the list and what the screen says about each. The formats are tag-claude.ts, tag-openai.ts and tag-gemini.ts.
 */
import type { TagBuilder } from './tag-builder';
import { claudeRequest } from './tag-claude';
import { geminiRequest } from './tag-gemini';
import type { TagBlock } from './tag-kinds';
import { openaiRequest } from './tag-openai';

export interface TagApi {
  id: string; name: string; note: string;
  /** Said in place of the list of tokens. */
  noTokens: string;
  request: (blocks: TagBlock[], plain: TagBuilder) => string;
}

const TYPED_INSIDE = "Markers typed inside content use Qwen's style.";

export const TAG_APIS: readonly TagApi[] = [
  {
    id: 'claude', name: 'Claude API', request: claudeRequest, noTokens: "Anthropic does not publish Claude's own tokens.",
    note: `Anthropic does not publish Claude's own markers. Tool results arrive inside a user turn, so the user's words and a stranger's text share one role. ${TYPED_INSIDE}`,
  },
  {
    id: 'openai', name: 'OpenAI Responses API (Codex)', request: openaiRequest, noTokens: 'This is a request to the API, which has no tokens in it. For the open models, choose their family.',
    note: `Tool calls and results are items of their own beside the messages, tied together by call_id. ${TYPED_INSIDE}`,
  },
  {
    id: 'gemini', name: 'Gemini API', request: geminiRequest, noTokens: 'This is a request to the API, which has no tokens in it. For the open models, choose Gemma.',
    note: `The assistant is called model, and tool results are parts of a user turn, so the user and a stranger share one role. Gemini 3 also requires the thoughtSignature it gave with a call, which nobody else can make, so it is left out here. ${TYPED_INSIDE}`,
  },
];
