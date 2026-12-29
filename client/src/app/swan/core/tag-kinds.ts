/*
 * Author: Claude Opus 5.6
 * Date: 28-Dec-2026
 * PURPOSE: The kinds of blocks the Tags screen puts together, in four layers: speaker markers, trained tags, harness tags and the
 *          content's own formatting. Says what each is called, what its name box means and what a new one holds. All sample text
 *          is made up. Ported from TagBlocks.swift.
 * SRP/DRY check: Pass - what a block is. How blocks become text is tag-builder.ts.
 */

export type TagLayer = 1 | 2 | 3 | 4;

interface KindFacts {
  layer: TagLayer;
  label: string;
  /** What the small name box means for this kind, or null when it has none. */
  nameLabel: string | null;
  usualName: string;
  /** What a newly added block says, so its place in the result shows at once. */
  usualText: string;
  /** Where it is from, for a kind whose name does not say so by itself. */
  about?: string;
}

const facts = (layer: TagLayer, label: string, usualText: string, nameLabel: string | null = null, usualName = '', about?: string): KindFacts =>
  ({ layer, label, nameLabel, usualName, usualText, about });

const NOTES = 'Meeting moved to Thursday.\nBring the Q3 numbers.';
const ANTIGRAVITY = 'A tag Antigravity writes into the user turn as plain text.';

/** In the order of the Add menu. */
export const TAG_KINDS = {
  system: facts(1, 'System turn', 'You are a helpful assistant. Use the tools when you need them.'),
  user: facts(1, 'User turn', 'Can you read notes.txt and tell me what changed?'),
  assistant: facts(1, 'Assistant turn', 'The meeting moved to Thursday, and you are asked to bring the Q3 numbers.'),
  tool: facts(1, 'Tool turn', NOTES, 'Tool name', 'read_file'),
  think: facts(2, 'Thinking', 'The user wants to know what changed. I should read the file before answering.'),
  call: facts(2, 'Tool call', '{"path": "notes.txt"}', 'Tool name', 'read_file'),
  result: facts(2, 'Tool result', NOTES, 'Tool name', 'read_file'),
  reminder: facts(3, 'System reminder', "Today's date is 2026-05-14."),
  document: facts(3, 'Document', NOTES, 'Source', 'notes.txt'),
  email: facts(3, 'Email tag', 'Hi, following up on my last message. Can you confirm the new date?', 'From', 'sam@example.com'),
  truncated: facts(3, 'Output truncated', '[1/212] Compiling main\n[2/212] Compiling helpers', 'Lines left out', '120'),
  numbered: facts(3, 'Line numbers', 'import os\n\nprint(os.getcwd())', 'First line', '1'),
  custom: facts(3, 'Your own tag', 'Anything the model should read as background.', 'Tag', 'context'),
  codexContext: facts(3, 'Codex environment', '  <cwd>/home/sam/garden</cwd>\n  <shell>zsh</shell>\n  <current_date>2026-05-14</current_date>\n  <timezone>America/New_York</timezone>',
    null, '', 'What Codex tells the model about the computer, in a user turn of its own.'),
  backgroundResult: facts(3, 'OpenCode background result', 'All 6 plant notes have a watering day.',
    'Attributes', 'kind="subagent" sessionID="ses_garden_child" state="completed" description="Check plant notes"', 'What OpenCode sends as a user turn when a background agent has ended.'),
  agyRequest: facts(3, 'Antigravity user request', 'Add a watering reminder to the tomato page.', null, '', ANTIGRAVITY),
  agyMetadata: facts(3, 'Antigravity metadata', `The current local time is: 2026-05-14T09:30:00-04:00.

The user's current state is as follows:
Active Document: /home/sam/garden/tomato.md (LANGUAGE_MARKDOWN)
Cursor is on line: 12
Other open documents:
- /home/sam/garden/app.py (LANGUAGE_PYTHON)`, null, '', ANTIGRAVITY),
  agySettings: facts(3, 'Antigravity settings change', "The user changed setting `Model Selection` from Example Small to Example Large. No need to comment on this change if the user doesn't ask about it. If reporting what model you are, please use a human readable name instead of the exact string.",
    null, '', ANTIGRAVITY),
  agySystem: facts(3, 'Antigravity system message', 'The garden test run finished with 4 passed.',
    'Message fields', 'timestamp=2026-05-14T13:30:02Z sender=system priority=MESSAGE_PRIORITY_LOW', `${ANTIGRAVITY} The sentence before it is written once for messages that follow each other.`),
  agyEphemeral: facts(3, 'Antigravity ephemeral message', 'The garden page has unsaved changes.',
    null, '', `${ANTIGRAVITY} Only its first sentence is confirmed; the lines below that are a guess after the system message.`),
  text: facts(4, 'Plain text', 'Plain words with no markup around them.'),
  json: facts(4, 'JSON', 'Meeting moved to Thursday.', 'Key', 'content'),
  html: facts(4, 'HTML', '<p>Meeting moved to <b>Thursday</b>.</p>', 'Tag', 'div'),
  heading: facts(4, 'Markdown heading', 'Notes from the last meeting.', 'Heading', 'Heading'),
  fence: facts(4, 'Code fence', 'print("hello")', 'Language'),
  yaml: facts(4, 'YAML header', 'The body of the page starts here.', 'Header', 'title: Example'),
  mail: facts(4, 'From: lines', 'Hi, can you confirm the new date?', 'From', 'sam@example.com'),
  quote: facts(4, 'Quoted reply', 'Can you confirm the new date?'),
} satisfies Record<string, KindFacts>;

export type TagKind = keyof typeof TAG_KINDS;
export const TAG_KIND_NAMES = Object.keys(TAG_KINDS) as TagKind[];
/** Layer 1 first. */
export const TAG_LAYER_NAMES = ['Speaker markers', 'Trained tags', 'Harness tags', 'Content formatting'];

export interface TagBlock {
  id: string;
  kind: TagKind;
  name: string;
  text: string;
  children: TagBlock[];
  /** Write this block's markers as ordinary characters, as a stranger typing them would. */
  typed: boolean;
}

/** Always with its keys in the same order, so that two trees can be compared as JSON. */
export function tagBlock(kind: TagKind, { name = TAG_KINDS[kind].usualName, text = '', children = [], typed = false }: Partial<Omit<TagBlock, 'id' | 'kind'>> = {}): TagBlock {
  return { id: crypto.randomUUID(), kind, name, text, children, typed };
}

/** A block as the Add menu makes it: with its usual name and some made-up text already in it. */
export function freshTagBlock(kind: TagKind): TagBlock { return tagBlock(kind, { text: TAG_KINDS[kind].usualText }); }
