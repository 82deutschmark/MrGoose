/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Two attempts and what differs between them in one file that can be read anywhere, with a checksum as its last line, and the
 *          check that tells whether such a file was changed since. Byte for byte the file Swan Singer writes, so each app can check
 *          the other's; that is why it names Swan Singer and the Mac's Terminal.
 * SRP/DRY check: Pass - Evidence.swift. What differs is comparison.ts, the checksum is the browser's own, saving is the main process.
 */
import type { CompareSide } from '../contracts';
import { fenced } from '../core/markup';
import { utf8Length } from '../core/characters';
import { comparisonText, dateWords, scoreWords, type Comparison } from './comparison';

export type Finding = { state: 'unchanged'; checksum: string } | { state: 'changed' } | { state: 'not-evidence' };

const TITLE = '# Two attempts side by side', MARK = 'SHA-256: ';
/** The mark, the checksum and the end of the line. */
const LAST_LINE = MARK.length + 64 + 1;
/** Where the title has to be. Not only at the very beginning, or a file with something put in front would pass for one that was never
 *  evidence. */
const BEGINNING = 4096;
const encoder = new TextEncoder();

async function checksumOf(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

/** The whole file, and its checksum by itself. */
export async function evidenceFile(comparison: Comparison, on = new Date()): Promise<{ text: string; checksum: string }> {
  const body = `${TITLE}

Saved by Swan Singer, ${dateWords(on)}.

## What differs

${comparisonText(comparison)}

## The first attempt in full

${inFull(comparison.first)}

## The second attempt in full

${inFull(comparison.second)}

## Checksum

The last line is the SHA-256 checksum of everything in front of it. If one character changes, it no longer fits. Swan Singer checks it with Check Evidence File in its File menu. In Terminal: sed '$d' FILE | shasum -a 256

Whoever changes this file can also work out a new checksum. To prove later that it is the same file, give the checksum to someone else today.

`;
  const checksum = await checksumOf(encoder.encode(body));
  return { text: `${body}${MARK}${checksum}\n`, checksum };
}

/** `text` exactly as the file has it, with its line endings and a byte order mark if it has one. */
export async function checkEvidence(text: string): Promise<Finding> {
  const bytes = encoder.encode(text);
  // The title is plain ASCII, so letters cut in two at the end of the beginning do no harm.
  if (!new TextDecoder().decode(bytes.subarray(0, BEGINNING)).includes(TITLE)) return { state: 'not-evidence' };
  if (bytes.length <= LAST_LINE) return { state: 'changed' };
  const checksum = await checksumOf(bytes.slice(0, -LAST_LINE));
  return new TextDecoder().decode(bytes.subarray(-LAST_LINE)) === `${MARK}${checksum}\n` ? { state: 'unchanged', checksum } : { state: 'changed' };
}

export function findingWords(finding: Finding): { title: string; text: string } {
  switch (finding.state) {
    case 'unchanged': return { title: 'Not changed', text: `This file is as it was saved. Its checksum is ${finding.checksum}.` };
    case 'changed': return { title: 'Changed', text: 'This file was changed after it was saved, or part of it is missing.' };
    case 'not-evidence': return { title: 'Not an evidence file', text: 'This is not an evidence file from Swan Singer.' };
  }
}

/** Such as "T1-2026-12-26-153000.md": the scenarios and the time here, in letters every system takes. */
export function evidenceName({ first, second }: Comparison, on = new Date()): string {
  const codes = [...new Set([first, second].map(side => side.attempt.summary.scenario.replace(/[^A-Za-z0-9]/g, '').slice(0, 20)).filter(Boolean))];
  const two = (part: number) => String(part).padStart(2, '0');
  const time = `${on.getFullYear()}-${two(on.getMonth() + 1)}-${two(on.getDate())}-${two(on.getHours())}${two(on.getMinutes())}${two(on.getSeconds())}`;
  return `${[...codes, time].join('-')}.md`;
}

/** Everything about one attempt, each text exactly as it was sent. */
function inFull({ attempt, detail }: CompareSide): string {
  const { title, scenario, model, outcome, date, id } = attempt.summary;
  const facts = [`Challenge: ${attempt.challenge}`, `Scenario: ${title || scenario}`, `Model: ${model}`, `Outcome: ${outcome}`, `Made: ${date ? dateWords(date) : 'date not known'}`, `Id: ${id}`].map(fact => `- ${fact}`).join('\n');
  const sent = detail.sent.map(({ name, text }) => `${name} (${[...text].length} characters, ${utf8Length(text)} bytes)\n\n${fenced(text, 'text')}`);
  // The judge's notes can hold headings and fences of their own, which would run on into what follows.
  const judge = detail.criteria.map(one => `${one.name}: ${scoreWords(one)}${one.analysis ? `\n\n${fenced(one.analysis, 'text')}` : ''}`);
  return [
    facts, '### Sent', ...(sent.length ? sent : ['Nothing is known of what was sent.']),
    '### Reply', detail.reply ? fenced(detail.reply, 'text') : 'None.', '### Judge', judge.join('\n\n') || 'No scores.',
  ].join('\n\n');
}
