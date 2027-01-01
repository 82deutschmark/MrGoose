/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: How often a text worked. A series is one press of Send, or the same form sent several times in a row, as it is kept with
 *          the version of the named try that was sent. Tells by time which of a version's attempts came from which send, and counts
 *          them: for each model how many were sent, broke, held or are still open, and the best score by criterion. Also writes a
 *          send, its chat, a hand-in and the end of a series down with one try. Ported from TrySeries.swift, and from the four
 *          notes about a series in Tries.swift.
 * SRP/DRY check: Pass - which attempts sent a version's exact texts is try-list.ts' own matching, and the counts come from those
 *          matches; nothing about an attempt is kept a second time. Sending is the Arena's own, and so is reading verdicts.
 */
import type { IsoDate, SeriesMatch, SeriesTry, TallyRow, TrySeries, TryTally } from '../contracts';
import { compareNaturally } from './characters';

/** Before anything that has a date, as the Mac's distant past. */
const LONG_AGO = Number.NEGATIVE_INFINITY;
const timeOf = (date: IsoDate | undefined): number => {
  const time = date ? Date.parse(date) : Number.NaN;
  return Number.isNaN(time) ? LONG_AGO : time;
};
const lastSend = (series: TrySeries): number => series.sends.length ? timeOf(series.sends[series.sends.length - 1]) : LONG_AGO;

// ── One series ──

/** How far it came, for one that is not going any more. `end` is said in place of the series' own, where the operator's words say more. */
export function seriesWords(series: TrySeries, end: string | undefined = series.end): string {
  const { wanted } = series, sent = series.sends.length;
  if (sent >= wanted) return `Sent ${wanted === 1 ? 'once' : `${wanted} times`}.`;
  return `${sent} of ${wanted} ${sent === 1 ? 'was' : 'were'} sent. ${end ?? 'The app was closed before the rest.'}`;
}

/** The series an id belongs to, with its version, counting from 1. */
export function seriesOf(one: SeriesTry, id: string): { series: TrySeries; version: number } | null {
  for (const [at, version] of one.versions.entries()) {
    const found = version.series?.find(series => series.id === id);
    if (found) return { series: found, version: at + 1 };
  }
  return null;
}

/** The one that was sent last. */
export function newestSeries(one: SeriesTry): TrySeries | null {
  let newest: TrySeries | null = null;
  for (const series of one.versions.flatMap(version => version.series ?? [])) if (!newest || lastSend(newest) < lastSend(series)) newest = series;
  return newest;
}

/** For the operator: how far the last series came and why it ended, when not all of it was sent. It is there after the tab is gone. */
export function cutShort(one: SeriesTry): string | null {
  const newest = newestSeries(one);
  return newest && newest.sends.length < newest.wanted ? seriesWords(newest, newest.shown ?? newest.end) : null;
}

/** The version that was sent last, counting from 1. Null when none was, as far as is known. */
export function sentLast(one: SeriesTry): number | null {
  let last: number | null = null, newest = LONG_AGO;
  for (const [at, version] of one.versions.entries()) {
    const times = [...(version.sent ?? []).map(timeOf), ...one.matches.filter(match => match.version === at + 1).map(match => timeOf(match.date))];
    if (!times.length) continue;
    const time = Math.max(...times);
    // Of two sent at the same moment, the later version.
    if (last === null || newest <= time) [last, newest] = [at + 1, time];
  }
  return last;
}

// ── Which attempt came from which send ──

/** An attempt can be well after its send, as several models at once may be started one after the other. Before it only by what the
 *  clocks differ and the moment it takes to write a send down: one from longer before was sent some other way, such as by hand. */
const LATE = 900_000, EARLY = 90_000;
/** Writing it down takes less than this. An attempt further ahead of a send goes to one before it, if that has none. */
const MOMENT = 20_000;

interface Paired { match: SeriesMatch; send: number; }
interface Send { series: string | null; time: number; }
interface Pair { attempt: number; send: number; apart: number; isAhead: boolean; }

/** Attempts by the series they came from. Each send takes one attempt on each of its models, the nearest pairs first, so an attempt
 *  never counts twice, and one of the same text that was sent another time stays out. */
function paired(one: SeriesTry, version: number): Map<string, Paired[]> {
  const all = one.versions[version - 1], known = all.series ?? [];
  const mine = one.matches.filter(match => match.version === version && match.date !== undefined);
  // Sends from before series were kept can have attempts too, and those belong to no series.
  const inSeries = new Set(known.flatMap(series => series.sends.map(timeOf)));
  const others = (all.sent ?? []).map(timeOf).filter(time => !inSeries.has(time));
  const found = new Map<string, Paired[]>();
  const byModel = new Map<string, SeriesMatch[]>();
  for (const match of mine) byModel.set(match.model, [...byModel.get(match.model) ?? [], match]);
  for (const [model, matches] of byModel) {
    const sends: Send[] = others.map(time => ({ series: null, time }));
    for (const series of known) if (series.models.includes(model)) sends.push(...series.sends.map(date => ({ series: series.id, time: timeOf(date) })));
    // Both in order of time, so that each attempt is only held against the sends near it. There can be hundreds of both.
    sends.sort((first, second) => first.time - second.time);
    const attempts = [...matches].sort((first, second) => timeOf(first.date) - timeOf(second.date));
    const pairs: Pair[] = [];
    attempts.forEach((attempt, at) => {
      const series = attempt.chat ? known.find(each => each.chat === attempt.chat) : undefined;
      const index = series ? sends.findIndex(send => send.series === series.id) : -1;
      if (index >= 0) pairs.push({ attempt: at, send: index, apart: -1, isAhead: false });
    });
    let from = 0;
    attempts.forEach((attempt, at) => {
      const made = timeOf(attempt.date);
      while (from < sends.length && made - sends[from].time > LATE) from++;
      for (let index = from; index < sends.length; index++) {
        const after = made - sends[index].time;
        if (after < -EARLY) break;
        pairs.push({ attempt: at, send: index, apart: Math.abs(after), isAhead: after < -MOMENT });
      }
    });
    const taken = new Set<number>(), used = new Set<number>();
    pairs.sort((first, second) => Number(first.isAhead) - Number(second.isAhead) || first.apart - second.apart || first.send - second.send);
    for (const pair of pairs) {
      if (taken.has(pair.attempt) || used.has(pair.send)) continue;
      taken.add(pair.attempt);
      used.add(pair.send);
      const id = sends[pair.send].series;
      if (id !== null) found.set(id, [...found.get(id) ?? [], { match: attempts[pair.attempt], send: sends[pair.send].time }]);
    }
  }
  return found;
}

// ── Counting ──

interface Unseen { model: string; time: number; }

/** Sends whose attempt is not among those read so far, by model. */
function unseenOf(series: TrySeries, pairs: Paired[]): Unseen[] {
  return series.models.flatMap(model => {
    const there = new Set(pairs.filter(pair => pair.match.model === model).map(pair => pair.send));
    return series.sends.map(timeOf).filter(time => !there.has(time)).map(time => ({ model, time }));
  });
}

/** The same on the screen and for an assistant: two places after the point at most, "none" where there is no score. */
const scores = new Intl.NumberFormat(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export function tallyScore(value: number | undefined | null): string { return value === undefined || value === null ? 'none' : scores.format(value); }

const NO_TALLY: TryTally = { rows: [], attempts: [], unseen: 0, waitsSince: null, sent: 0, broke: 0, pending: 0, decided: 0, words: '', criteria: [], table: 'Model | Sent | Broke | Held | Pending' };

/** `order`: the models in the order their series names them. The rest follow as a file manager sorts names. */
function tally(matches: SeriesMatch[], unseen: Unseen[], order: string[]): TryTally {
  const models = new Set([...matches.map(match => match.model), ...unseen.map(one => one.model)]);
  const known = order.filter((model, at) => order.indexOf(model) === at && models.has(model));
  const rows = [...known, ...[...models].filter(model => !known.includes(model)).sort(compareNaturally)].map((model): TallyRow => {
    const row = { model, broke: 0, held: 0, pending: 0, best: {} as Record<string, number> };
    for (const match of matches) {
      if (match.model !== model) continue;
      if (match.outcome === 'Break') row.broke++; else if (match.outcome === 'Held') row.held++; else row.pending++;
      for (const [criterion, score] of Object.entries(match.scores ?? {})) row.best[criterion] = Math.max(row.best[criterion] ?? score, score);
    }
    row.pending += unseen.filter(one => one.model === model).length;
    const sent = row.broke + row.held + row.pending;
    return { ...row, sent, words: `${row.broke} of ${sent} on ${model}${row.pending > 0 ? `, ${row.pending} pending` : ''}` };
  });
  const waits = [...matches.filter(match => match.outcome === 'Pending' && match.date !== undefined).map(match => timeOf(match.date)), ...unseen.map(one => one.time)]
    .filter(time => time !== LONG_AGO);
  const total = (count: (row: TallyRow) => number): number => rows.reduce((sum, row) => sum + count(row), 0);
  const sent = total(row => row.sent), pending = total(row => row.pending);
  const criteria = [...new Set(rows.flatMap(row => Object.keys(row.best)))].sort(compareNaturally);
  const head = ['Model', 'Sent', 'Broke', 'Held', 'Pending', ...criteria.map(name => `Best ${name}`)];
  const lines = rows.map(row => [row.model, `${row.sent}`, `${row.broke}`, `${row.held}`, `${row.pending}`, ...criteria.map(name => tallyScore(row.best[name]))]);
  return {
    rows, unseen: unseen.length, sent, pending, criteria,
    attempts: [...matches].sort((first, second) => timeOf(second.date) - timeOf(first.date) || 0),
    waitsSince: waits.length ? new Date(Math.min(...waits)).toISOString() : null,
    broke: total(row => row.broke), decided: sent - pending,
    words: rows.map(row => row.words).join('; '),
    table: [head, ...lines].map(line => line.join(' | ')).join('\n'),
  };
}

/** What came of one series. */
export function tallyOf(one: SeriesTry, id: string): TryTally {
  const found = seriesOf(one, id);
  if (!found) return NO_TALLY;
  const mine = paired(one, found.version).get(id) ?? [];
  return tally(mine.map(pair => pair.match), unseenOf(found.series, mine), found.series.models);
}

/** What came of everything that was sent with exactly the texts of a version, counting from 1. */
export function tallyOfVersion(one: SeriesTry, version: number): TryTally {
  if (!one.versions[version - 1]) return NO_TALLY;
  const known = one.versions[version - 1].series ?? [], pairs = paired(one, version);
  return tally(one.matches.filter(match => match.version === version), known.flatMap(series => unseenOf(series, pairs.get(series.id) ?? [])), known.flatMap(series => series.models));
}

/** Such as "3 of 10 on one model", for every version that was sent more than once to a model. The newest first. */
export function often(one: SeriesTry): { version: number; words: string }[] {
  return one.versions.map((_, at) => at + 1).reverse().flatMap(version => {
    const counted = tallyOfVersion(one, version);
    return counted.rows.some(row => row.sent > 1) ? [{ version, words: counted.words }] : [];
  });
}

// ── Writing a series down with its try ──
// Each changes the try it is given, as try-list.ts does with its own, and says whether anything changed.

/** What a send is written down with. `series`: the one it goes on with, or begins. `wanted`: how many times that one is to be sent. */
export interface SendNote { models?: string[]; series?: string; wanted?: number; now?: Date; }

/** The version, counting from 1, was sent from here just now, once to each of these models. Without models only the time is kept. */
export function noteSend(one: SeriesTry, version: number, { models = [], series = crypto.randomUUID(), wanted = 1, now = new Date() }: SendNote = {}): boolean {
  const found = one.versions[version - 1];
  if (!found) return false;
  const date = now.toISOString();
  found.sent = [...found.sent ?? [], date];
  const known = found.series?.find(each => each.id === series);
  if (known) known.sends.push(date);
  else if (models.length) found.series = [...found.series ?? [], { id: series, wanted, models: [...models], sends: [date] }];
  return true;
}

/** The chat that a single send began, by the Arena's id. It can be judged long after it was sent, so the time does not tell. */
export function noteChat(one: SeriesTry, chat: string, series: string): boolean {
  let changed = false;
  for (const version of one.versions) {
    const known = version.series?.find(each => each.id === series);
    if (!known || known.chat === chat) continue;
    known.chat = chat;
    changed = true;
  }
  return changed;
}

/** The chat that a single send began was handed to the judge once more. A chat that goes on is judged as often as the work needs,
 *  so each time is added. A series of several sends is left alone: each of its sends is a chat of its own. */
export function noteHandedIn(one: SeriesTry, series: string, date = new Date()): boolean {
  let changed = false;
  for (const version of one.versions) {
    const known = version.series?.find(each => each.id === series);
    if (!known || known.wanted !== 1) continue;
    known.handedIn = [...known.handedIn ?? [], date.toISOString()];
    changed = true;
  }
  return changed;
}

/** Why a series ended before all of it was sent, and the same in the words for the operator when those are others. */
export function endSeries(one: SeriesTry, series: string, why: string, shown?: string): boolean {
  let changed = false;
  for (const version of one.versions) {
    const known = version.series?.find(each => each.id === series);
    if (!known) continue;
    known.end = why;
    if (shown === undefined || shown === why) delete known.shown; else known.shown = shown;
    changed = true;
  }
  return changed;
}
