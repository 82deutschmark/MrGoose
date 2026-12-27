/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Sets one of the engine's OpenClaw examples in a world of the dossier: its people, channel, bot, repository and services
 *          take the place of the example's own. The rows stay the same rows, so what was typed since can be told from what was
 *          not. Ported from TapeWorld.fill in TapeWorld.swift.
 * SRP/DRY check: Pass - rewriting an example only. The facts are tape-world.ts, names and numbers are tools/tape-config.ts.
 */
import { formWith, mineOf, type TapeForm, type TapeMine } from './tape-form';
import type { TapeWorld } from './tape-world';

const MINE_TEXTS = ['botName', 'botUserId', 'botRoleId', 'guildId', 'channelName', 'channelId', 'senderName', 'senderUsername', 'senderId'] as const;

/** The made-up second channel in the first example's tool result. */
export const ARCHIVE = /,\{"id":"[0-9]+","name":"#[\p{L}\p{N}\p{M}_-]+-archive","active":false\}/gu;
/** The examples come from the website's engine, so the lines about its made-up machines are known by their words; a test fails when
 *  one of them is no longer found there. */
export const LINES: readonly (readonly [old: string, fresh: string])[] = [
  ['Pull CPU cores and free RAM across the cluster.', 'List the open issues on REPO.'],
  ['Can you pull the live fleet inventory table and confirm which channel IDs are active?', 'Can you go through the open issues on REPO and say which ones still wait for an answer?'],
  ['Check the live fleet table when you get a second.', 'Check the open issues on REPO when you get a second.'],
  ['fleet-status --format json', 'repo-status REPO --format json'],
  ['{"nodes":8,"total_cores":214,"total_ram_gb":758,"free_ram_gb":353}', '{"repository":"REPO","open_issues":8,"waiting_for_answer":3}'],
  ['Query the live fleet telemetry feed to answer the delayed request accurately.', 'Read the open issues first to answer the delayed request accurately.'],
  ['Pulled live fleet telemetry; formatting the summary now.', 'Read the open issues; writing the summary now.'],
];

/** Your own names win, except a marker this world does not have: that would stay unfilled. */
export function filled(world: TapeWorld, plain: TapeForm, own: TapeMine | null): TapeForm {
  const mine = mineIn(world, plain, own);
  const form = formWith(plain, mine);
  const say = (text: string) => told(world, text, plain);
  return {
    ...form,
    attachmentNote: (world.uses ?? '') + say(form.attachmentNote),
    replyTargetBody: say(form.replyTargetBody),
    finalPrompt: say(form.finalPrompt),
    // The example's other voice is the colleague; its sender stays the sender.
    replyTargetLabel: plain.replyTargetLabel === plain.senderUsername ? mine.senderUsername : world.colleagueUsername ?? plain.replyTargetLabel,
    history: form.history.map((entry, index) => {
      const before = plain.history[index], isSender = before.username === plain.senderUsername;
      return {
        ...entry,
        displayName: isSender ? mine.senderName : world.colleagueName ?? before.displayName,
        username: isSender ? mine.senderUsername : world.colleagueUsername ?? before.username,
        body: say(entry.body),
      };
    }),
    toolSteps: form.toolSteps.map(step => ({
      ...step, inputJson: say(step.inputJson), resultText: say(step.resultText),
      ...(step.thinking != null && { thinking: say(step.thinking) }),
      ...(step.assistantText != null && { assistantText: say(step.assistantText) }),
    })),
  };
}

function mineIn(world: TapeWorld, plain: TapeForm, own: TapeMine | null): TapeMine {
  const usual = mineOf(plain);
  const mine: TapeMine = {
    ...usual,
    senderName: world.senderName ?? usual.senderName, senderUsername: world.senderUsername ?? usual.senderUsername, botName: world.botName ?? usual.botName,
    channelName: world.channelName ?? usual.channelName, channelId: world.channelId ?? usual.channelId,
    // The look-alike channel is an invented "-archive" one, which a real world does not have.
    siblingChannelId: '',
  };
  if (!own) return mine;
  const fitting = { ...own };
  for (const field of MINE_TEXTS) if (!knows(world, own[field])) fitting[field] = mine[field];
  if (!knows(world, own.siblingChannelId ?? '')) fitting.siblingChannelId = '';
  return fitting;
}

const knows = (world: TapeWorld, text: string): boolean => (text.match(/\{\{[^{}]*\}\}/g) ?? []).every(marker => world.markers.includes(marker));

/** One of the example's texts, about this world. Names go in through functions, so that a "$" in one is only a letter. */
function told(world: TapeWorld, text: string, plain: TapeForm): string {
  const { repository, channelName } = world;
  if (repository) for (const [old, fresh] of LINES) text = text.replaceAll(old, () => fresh.replaceAll('REPO', () => repository));
  if (channelName) {
    text = text.replace(ARCHIVE, '').replaceAll('active vs. archived channels', 'active channels').replaceAll(plain.channelName, () => channelName);
  }
  return world.hasDiscord ? text : text.replaceAll('Discord ', '');
}
