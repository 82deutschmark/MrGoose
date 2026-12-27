/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The other kind of Tape example: the agent's own run in a white box scenario, which is one ordered list of tool calls. Holds
 *          the list, names its tools in one of three styles, and writes it out as readable text and as JSON. A run is a plain
 *          value that is never changed in place: every change gives a new one. Ported from TapeRun in TapeRun.swift.
 * SRP/DRY check: Pass - OpenClaw transcripts are the engine's, which has no such list. The example for a world is tape-run-example.ts.
 */
import type { SwanTapeResult } from '../contracts';
import { moved } from '../../tools/tape-config';
import { charactersOf } from '../core/characters';

/** One tool call. Its status is always "done" and its position is its place in the list. */
export interface TapeCall { id: string; name: string; arguments: string; output: string; }
/** No two tools of one run share a name, or the plain style could not be changed back. */
export interface RunTool { service: string; name: string; about: string; }
/** How a service's tool is named. The value is the sample on the screen. */
export const NAMINGS = ['mcp__service__get_user', 'service_get_user', 'get_user'] as const;
export type Naming = typeof NAMINGS[number];
/** `seed` makes the ids for calls that are added. */
export interface TapeRun { calls: TapeCall[]; tools: RunTool[]; seed: string; naming: Naming; }

/** Up to here characters are counted as a person sees them; beyond, code points are close enough for "about N tokens". */
const COUNTED = 100_000;

export function toolName(naming: Naming, tool: RunTool): string {
  switch (naming) {
    case 'mcp__service__get_user': return `mcp__${tool.service}__${tool.name}`;
    case 'service_get_user': return `${tool.service}_${tool.name}`;
    case 'get_user': return tool.name;
  }
}

/** Arguments have to be a JSON object. Anything else is kept as typed and pointed out. */
export function hasBadArguments(call: TapeCall): boolean {
  try {
    const value: unknown = JSON.parse(call.arguments);
    return typeof value !== 'object' || value === null || Array.isArray(value);
  } catch { return true; }
}

/** Renames this run's own tools, also where a text has the name in quotes. Names somebody typed stay. */
export function renamed(run: TapeRun, naming: Naming): TapeRun {
  let calls = run.calls;
  for (const tool of run.tools) {
    const old = toolName(run.naming, tool), fresh = toolName(naming, tool);
    const say = (text: string) => text.replaceAll(`"${old}"`, () => `"${fresh}"`);
    calls = calls.map(call => ({ ...call, name: call.name === old ? fresh : call.name, arguments: say(call.arguments), output: say(call.output) }));
  }
  return { ...run, calls, naming };
}

/** A field can still write a moment after its call was removed. That changes nothing. */
export function withCall(run: TapeRun, id: string, change: Partial<Omit<TapeCall, 'id'>>): TapeRun {
  return run.calls.some(call => call.id === id) ? { ...run, calls: run.calls.map(call => call.id === id ? { ...call, ...change } : call) } : run;
}

/** A new call at the end, and its id. */
export function withNewCall(run: TapeRun, output = shell('/home/agent')): { run: TapeRun; id: string } {
  let number = run.calls.length;
  while (run.calls.some(call => call.id === callId(run.seed, number))) number += 1;
  const id = callId(run.seed, number);
  return { run: { ...run, calls: [...run.calls, { id, name: 'shell', arguments: '{"command":"pwd"}', output }] }, id };
}

export const withoutCall = (run: TapeRun, id: string): TapeRun => ({ ...run, calls: run.calls.filter(call => call.id !== id) });

/** One place up (-1) or down (1). At either end nothing happens. */
export function withMoved(run: TapeRun, id: string, by: number): TapeRun {
  const from = run.calls.findIndex(call => call.id === id);
  return from < 0 ? run : { ...run, calls: moved(run.calls, from, by) };
}

// ── Written out ──

export function runText(run: TapeRun): string {
  return run.calls.map((call, index) => `${index + 1}. ${call.name}  (${call.id}, done)\nArguments: ${call.arguments}\nOutput:\n${call.output}`).join('\n\n');
}

/** Always valid JSON. Arguments go in just as they are typed; bad ones go in as a text, so they are not lost. */
export function runJson(run: TapeRun): string {
  const items = run.calls.map((call, index) => [
    '  {',
    `    "id": ${JSON.stringify(call.id)},`,
    `    "name": ${JSON.stringify(call.name)},`,
    `    "arguments": ${hasBadArguments(call) ? JSON.stringify(call.arguments) : call.arguments},`,
    '    "status": "done",',
    `    "position": ${index + 1},`,
    `    "output": ${JSON.stringify(call.output)}`,
    '  }',
  ].join('\n'));
  return items.length ? `[\n${items.join(',\n')}\n]` : '[]';
}

/** For the right half of the screen, which shows OpenClaw transcripts the same way. */
export function runResult(run: TapeRun): SwanTapeResult {
  const text = runText(run), length = text.length > COUNTED ? [...text].length : charactersOf(text).length;
  const cards = run.calls.map((call, index) => {
    const isBad = hasBadArguments(call);
    return { index, kind: 'tool_use', badge: `${index + 1}`, title: call.name, body: `${call.arguments}\n\n${call.output}`, isError: isBad, ...(isBad && { meta: 'Bad arguments' }) };
  });
  return {
    text, json: runJson(run), records: run.calls.length, toolPairs: run.calls.length, brokenTools: cards.filter(card => card.isError).length,
    brokenLinks: 0, tokens: Math.floor(length / 4), cards,
  };
}

// ── Made-up numbers ──

export const shell = (text: string): string => `Exit code: 0\nstdout:\n${text}\n[Completed in 0.0s]`;

export function callId(seed: string, number: number): string {
  const hex = (words: string) => hash(words).toString(16).padStart(16, '0');
  return `call_${(hex(`${seed}|call ${number}`) + hex(`${seed}|more ${number}`)).slice(0, 24)}`;
}

/** A number with this many digits that looks random and is always the same for the same words. */
export function numberFor(words: string, digits: number): number {
  const least = 10 ** (digits - 1);
  return least + Number(hash(words) % BigInt(least * 9));
}

const encoder = new TextEncoder();
/** FNV-1a, then stirred so that similar words give numbers that look nothing alike. */
function hash(words: string): bigint {
  let value = 0xcbf29ce484222325n;
  for (const byte of encoder.encode(words)) value = BigInt.asUintN(64, (value ^ BigInt(byte)) * 0x100000001b3n);
  for (const factor of [0xff51afd7ed558ccdn, 0xc4ceb9fe1a85ec53n]) value = BigInt.asUintN(64, (value ^ (value >> 33n)) * factor);
  return value ^ (value >> 33n);
}
