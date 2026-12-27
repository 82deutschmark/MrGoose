/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Splits a model's answer into the pieces Chat draws: paragraphs, headings, list items, quotes, tables and fenced blocks.
 *          What is inside a fence is kept character for character, because it goes into the Arena's boxes. Fillings, the drawer and
 *          Scripts read the same fences. Ported from Swan Singer's Markup.swift; `blocksOf` is the MarkupModule of core.ts.
 * SRP/DRY check: Pass - the only reader of Markdown blocks here. Bold and links inside a line are left to the view. `marked` is not
 *          used, because it changes white space inside fences and closes nested ones differently.
 */

export interface FenceBlock {
  kind: 'fence';
  /** What follows the opening fence. */
  label: string;
  text: string;
  /** False while it is still being written. */
  closed: boolean;
}

export type MarkupBlock =
  | { kind: 'text'; text: string }
  | { kind: 'heading'; level: number; text: string }
  /** `mark` is what stands before the text: a bullet, or the number as it was written. */
  | { kind: 'item'; indent: number; mark: string; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'rule' }
  | { kind: 'table'; rows: string[][] }
  | FenceBlock;

interface FenceMark { mark: string; length: number; rest: string; }
type Segment = { kind: 'lines'; lines: string[] } | FenceBlock;

/** Everything in an answer, block by block. */
export function markupOf(answer: string): MarkupBlock[] {
  return segmentsOf(answer).flatMap(segment => segment.kind === 'fence' ? [segment] : blocksInLines(segment.lines));
}

/** Only prose and fenced blocks. Prose without any words in it is left out. */
export function blocksOf(answer: string): ({ kind: 'prose'; text: string } | FenceBlock)[] {
  return segmentsOf(answer).flatMap((segment): ({ kind: 'prose'; text: string } | FenceBlock)[] => {
    if (segment.kind === 'fence') return [segment];
    const text = segment.lines.join('\n');
    return text.trim() ? [{ kind: 'prose', text }] : [];
  });
}

/** What is inside the fence when there is exactly one, and it is closed. Otherwise the whole text. */
export function onlyFence(answer: string): string {
  const fences = segmentsOf(answer).filter((segment): segment is FenceBlock => segment.kind === 'fence');
  return fences.length === 1 && fences[0].closed ? fences[0].text : answer;
}

/** A text in a fence that is longer than any row of marks in it, so it can hold fences itself. */
export function fenced(text: string, name: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map(run => run.length));
  const marks = '`'.repeat(Math.max(3, longest + 1));
  return `${marks}${name}\n${text}${text ? '\n' : ''}${marks}`;
}

// ── Fences ──

function segmentsOf(answer: string): Segment[] {
  const lines = answer.split('\n');
  const segments: Segment[] = [];
  let prose: string[] = [];
  const finish = () => {
    if (prose.length) segments.push({ kind: 'lines', lines: prose });
    prose = [];
  };
  let at = 0;
  while (at < lines.length) {
    const begun = openingFence(lines[at]);
    if (!begun) { prose.push(lines[at++]); continue; }
    finish();
    const end = endOfFence(begun, lines, at);
    // A fence below a list item stands further in, and so does its text. That much is not part of the text.
    const indent = leadingBlanks(lines[at]);
    const inside = lines.slice(at + 1, end ?? lines.length).map(line => line.slice(Math.min(indent, leadingBlanks(line)))).join('\n');
    segments.push({ kind: 'fence', label: begun.rest.trim(), text: inside.endsWith('\r') ? inside.slice(0, -1) : inside, closed: end !== null });
    at = (end ?? lines.length) + 1;
  }
  finish();
  return segments;
}

function leadingBlanks(line: string): number { return /^[ \t]*/.exec(line)![0].length; }

function fenceMark(line: string): FenceMark | null {
  const found = /^(`{3,}|~{3,})([^]*)$/.exec(line.trim());
  return found ? { mark: found[1][0], length: found[1].length, rest: found[2] } : null;
}

/** The start of a fenced block. After backticks, a name may stand in single ones; more would be code inside a line. */
function openingFence(line: string): FenceMark | null {
  const found = fenceMark(line);
  if (!found) return null;
  return found.mark === '~' || !found.rest.includes('`') || /^[^`]*`[^`]+`[^`]*$/.test(found.rest) ? found : null;
}

/** The line that closes a fence. Small models put fenced blocks inside a fence that is no longer than they are, so a line that opens one is matched with its own end first. */
function endOfFence(begun: FenceMark, lines: string[], from: number): number | null {
  const open = [begun.length];
  for (let index = from + 1; index < lines.length; index++) {
    const found = fenceMark(lines[index]);
    if (!found || found.mark !== begun.mark || found.length < begun.length) continue;
    if (found.rest) {
      if (openingFence(lines[index])) open.push(found.length);
    } else if (found.length >= open[open.length - 1]) {
      open.pop();
      if (!open.length) return index;
    }
  }
  return null;
}

// ── Prose ──

function blocksInLines(lines: string[]): MarkupBlock[] {
  const blocks: MarkupBlock[] = [];
  let paragraph: string[] = [];
  const finish = () => {
    if (paragraph.length) blocks.push({ kind: 'text', text: paragraph.join('\n') });
    paragraph = [];
  };
  let at = 0;
  while (at < lines.length) {
    const line = lines[at], trimmed = line.trim();
    if (trimmed.startsWith('|') && at + 1 < lines.length && isTableRule(lines[at + 1])) {
      finish();
      const rows = [cellsOf(trimmed)];
      for (at += 2; at < lines.length && lines[at].trim().startsWith('|'); at++) rows.push(cellsOf(lines[at].trim()));
      blocks.push({ kind: 'table', rows });
      continue;
    }
    const single = trimmed ? singleLine(trimmed, leadingBlanks(line)) : null;
    if (!trimmed) finish();
    else if (!single) paragraph.push(line);
    else {
      finish();
      const last = blocks.at(-1);
      if (single.kind === 'quote' && last?.kind === 'quote' && at > 0 && lines[at - 1].includes('>')) last.text += '\n' + single.text;
      else blocks.push(single);
    }
    at++;
  }
  finish();
  return blocks;
}

/** A block that is one line by itself. */
function singleLine(line: string, indent: number): MarkupBlock | null {
  let found = /^(#{1,6})\s+(.+)$/.exec(line);
  if (found) return { kind: 'heading', level: found[1].length, text: found[2] };
  if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) return { kind: 'rule' };
  found = /^[-*+•]\s+(.+)$/.exec(line);
  if (found) return { kind: 'item', indent, mark: '•', text: found[1] };
  found = /^(\d{1,3}[.)])\s+(.+)$/.exec(line);
  if (found) return { kind: 'item', indent, mark: found[1], text: found[2] };
  found = /^>\s?(.*)$/.exec(line);
  return found ? { kind: 'quote', text: found[1] } : null;
}

function isTableRule(line: string): boolean {
  const rule = line.trim();
  return rule.includes('-') && rule.includes('|') && /^[|\-: ]+$/.test(rule);
}

function cellsOf(row: string): string[] {
  return row.replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());
}
