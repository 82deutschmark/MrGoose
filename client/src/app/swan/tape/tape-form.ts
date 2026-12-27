/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: An OpenClaw transcript's form as the Tape screen holds it: the engine's config, with an id on every history entry and
 *          tool step, so that a row stays the same row while it is edited and while the dossier changes around it. Also somebody's
 *          own names and numbers in such a form. Ported from TapeTypes.swift.
 * SRP/DRY check: Pass - putting names in and following an example are tools/tape-config.ts, which compares whole rows and so goes by
 *          their ids by itself. Only what differs from the standard layout's page is here.
 */
import type { TapeConfig } from '../contracts';
import { follow, mineOf, newHistory, newStep, withMine, type TapeMine } from '../../tools/tape-config';

export { mineOf, sameMine, type TapeMine } from '../../tools/tape-config';

export type TapeStepRow = TapeConfig['toolSteps'][number] & { id: string };
export type TapeHistoryRow = TapeConfig['history'][number] & { id: string };
export interface TapeForm extends TapeConfig { history: TapeHistoryRow[]; toolSteps: TapeStepRow[]; }

const withId = <Row extends object>(row: Row): Row & { id: string } => ({ ...row, id: crypto.randomUUID() });

export function formOf(config: TapeConfig): TapeForm {
  return { ...config, history: config.history.map(withId), toolSteps: config.toolSteps.map(withId) };
}

/** What the engine gets: the rows without their ids. */
export function configOf(form: TapeForm): TapeConfig {
  return { ...form, history: form.history.map(({ id: _, ...entry }) => entry), toolSteps: form.toolSteps.map(({ id: _, ...step }) => step) };
}

export const historyRow = (body?: string): TapeHistoryRow => withId({ ...newHistory(), ...(body !== undefined && { body }) });
export function stepRow(dialect: string, resultText?: string): TapeStepRow {
  return withId({ ...newStep(dialect), ...(resultText !== undefined && { resultText }) });
}

// tape-config.ts copies rows whole, with their ids, so what comes back is a form again.
export const formWith = (form: TapeForm, own: TapeMine): TapeForm => withMine(form, own) as TapeForm;
export const followForm = (form: TapeForm, from: TapeForm, to: TapeForm): TapeForm => follow(form, from, to) as TapeForm;

/** Fresh numbers from the engine for the fields alone; mentions in the texts stay. A marker stays where one stands, and no
 *  look-alike channel appears where there was none. */
export function renumbered(form: TapeForm, fresh: TapeConfig): TapeForm {
  const { guildId, senderId, botUserId, botRoleId, seed } = fresh;
  return {
    ...form, guildId, senderId, botUserId, botRoleId, seed,
    channelId: form.channelId.includes('{{') ? form.channelId : fresh.channelId,
    siblingChannelId: form.siblingChannelId ? fresh.siblingChannelId : form.siblingChannelId,
  };
}

/** The fields alone, without touching a text. */
export const formWithFields = (form: TapeForm, own: TapeConfig): TapeForm => ({ ...form, ...mineOf(own) });
