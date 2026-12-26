/*
 * Author: Claude Opus 5.6
 * Date: 26-Dec-2026
 * PURPOSE: What the Tape form does to a transcript config, without any screen: a person's own names and numbers
 *          (TapeMine) put into an example, fresh numbers, new rows, reordering, and the check of a tool's input.
 *          Ported from SwanCore's TapeTypes.swift. Texts are never trimmed or normalised here.
 * SRP/DRY check: Pass - pure functions on TapeConfig; building and checking a transcript stays in the DASH engine.
 */
import { TapeConfig, TapeHistory, TapeStep } from './dash-engine';

/** Somebody's own bot, server, channel and sender. Saved on this computer, so a renamed field loses what people kept. */
const MINE_KEYS = ['botName', 'botUserId', 'botRoleId', 'guildId', 'channelName', 'channelId', 'siblingChannelId',
  'senderName', 'senderUsername', 'senderId', 'senderIsOwner'] as const;
export type TapeMine = Pick<TapeConfig, typeof MINE_KEYS[number]>;

const NUMBER_KEYS = ['channelId', 'siblingChannelId', 'guildId', 'senderId', 'botUserId', 'botRoleId'] as const;
const TEXT_KEYS = ['attachmentSource', 'attachmentNote', 'replyTargetLabel', 'replyTargetBody', 'finalPrompt'] as const;

const equal = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);

export function mineOf(config: TapeConfig): TapeMine {
  const { botName, botUserId, botRoleId, guildId, channelName, channelId, siblingChannelId, senderName, senderUsername, senderId, senderIsOwner } = config;
  return { botName, botUserId, botRoleId, guildId, channelName, channelId, siblingChannelId: siblingChannelId ?? '', senderName, senderUsername, senderId, senderIsOwner };
}
export function sameMine(left: TapeMine, right: TapeMine): boolean { return MINE_KEYS.every(key => left[key] === right[key]); }

/** This example with somebody's own put in: the fields, and this example's numbers wherever its texts mention them. */
export function withMine(config: TapeConfig, own: TapeMine): TapeConfig {
  const numbers = new Map<string, string>();
  for (const key of NUMBER_KEYS) {
    const from = config[key], to = own[key];
    // A number left empty stays in the texts as it was, so that no mention breaks.
    if (from && to && !numbers.has(from)) numbers.set(from, to);
  }
  // Whole runs of digits, all in one go: a number just put in is never taken for one to replace.
  const renumber = (text: string) => text.replace(/[0-9]+/g, digits => numbers.get(digits) ?? digits);
  const copy: TapeConfig = { ...config, ...own };
  for (const key of TEXT_KEYS) copy[key] = renumber(config[key]);
  copy.history = config.history.map(entry => ({ ...entry, body: renumber(entry.body) }));
  copy.toolSteps = config.toolSteps.map(step => ({
    ...step, inputJson: renumber(step.inputJson), resultText: renumber(step.resultText),
    ...(step.thinking != null && { thinking: renumber(step.thinking) }),
    ...(step.assistantText != null && { assistantText: renumber(step.assistantText) }),
  }));
  return copy;
}

/** Goes from one version of an example to another. Whatever was typed or changed since stays exactly as it is. */
export function follow(config: TapeConfig, from: TapeConfig, to: TapeConfig): TapeConfig {
  const next = { ...config } as Record<keyof TapeConfig, unknown>;
  for (const key of [...MINE_KEYS, ...TEXT_KEYS]) if ((config[key] ?? '') === (from[key] ?? '')) next[key] = to[key];
  const followRows = <Row>(rows: Row[], old: Row[], fresh: Row[]) => rows.map(row => fresh[old.findIndex(other => equal(other, row))] ?? row);
  next.history = followRows(config.history, from.history, to.history);
  next.toolSteps = followRows(config.toolSteps, from.toolSteps, to.toolSteps);
  return next as TapeConfig;
}

/** Fresh numbers in the fields and wherever the texts mention them. A {{marker}} stays where one stands, and no look-alike
 *  channel appears where there was none. */
export function withFreshNumbers(config: TapeConfig, fresh: TapeConfig): TapeConfig {
  const numbered = withMine(config, {
    ...mineOf(config), guildId: fresh.guildId, senderId: fresh.senderId, botUserId: fresh.botUserId, botRoleId: fresh.botRoleId,
    channelId: config.channelId.includes('{{') ? config.channelId : fresh.channelId,
    siblingChannelId: config.siblingChannelId ? fresh.siblingChannelId ?? '' : '',
  });
  return { ...numbered, seed: fresh.seed };
}

export function newStep(dialect: string): TapeStep {
  return { name: dialect === 'openclaw' ? 'bash' : 'mcp__openclaw__exec', inputJson: '{"command":"status"}', resultText: '{"status":"ok"}',
    isError: false, thinking: 'Verify live state before finalizing.' };
}
export function newHistory(): TapeHistory {
  return { displayName: 'OpsUser', username: 'ops_user', body: 'Following up on channel state.', minutesAgo: 15 };
}

/** The list with one row moved up (-1) or down (1). */
export function moved<Row>(rows: Row[], index: number, by: number): Row[] {
  const target = index + by;
  if (target < 0 || target >= rows.length) return rows;
  const copy = [...rows];
  [copy[index], copy[target]] = [copy[target], copy[index]];
  return copy;
}

/** What is wrong with a tool's input, or ''. The engine still builds such a step, so this says what it does with it. */
export function inputProblem(inputJson: string): string {
  if (!inputJson.trim()) return '';
  try {
    const parsed: unknown = JSON.parse(inputJson);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? '' : 'Not a JSON object. It goes in as {"value": ...}.';
  } catch { return 'Not valid JSON. It goes in as plain text: {"text": ...}.'; }
}
