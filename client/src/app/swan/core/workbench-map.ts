/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The map of what was tried: techniques down, surfaces across, for everything or for one challenge, world, scenario or
 *          model. There is a row for each main technique, which counts what is beneath it too, and one for each of those. Each
 *          square says how many submissions and attempts there were, how many broke, which notes belong to it, and what is only
 *          suggested. How attempts ended is handed in each time and never kept, so a map is as fresh as the results are. It can be
 *          copied as a table, and other tables become text here too. With thousands of submissions it takes a moment.
 *          Ported from WorkbenchMap.swift.
 * SRP/DRY check: Pass - values only. What was filed where is workbench-documents.ts, how it ended the list of past attempts, what
 *          kind of surface a key stands for workbench-values.ts, what is beneath which technique technique-outline.ts.
 */
import type { Filing, LibraryTerm, PastAttempt, ResearchNote, RunSummary, ScenarioRef, Submission, SurfaceKind } from '../contracts';
import { compareExactly } from './characters';
import { TechniqueOutline } from './technique-outline';
import { SURFACE_KINDS, sameScenario, scenarioId, surfaceKind, surfaceName, surfaceTitle, timeOf, worldOf } from './workbench-values';

/** What the map is limited to. All that is set has to fit. `world`: such as "WB1"; the same one can stand for another world in
 *  another challenge, so set the challenge with it. `model`: as the attempts have it; then only the attempts with this model count. */
export interface MapScope { challenge?: string; world?: string; scenario?: ScenarioRef; model?: string; }
export const EVERYTHING: MapScope = {};

/** Whether a scenario belongs to a scope. The model does not matter here. */
export function scopeHas(scope: MapScope, one: ScenarioRef): boolean {
  return (scope.challenge === undefined || one.challenge === scope.challenge) && (scope.world === undefined || worldOf(one) === scope.world)
    && (scope.scenario === undefined || sameScenario(one, scope.scenario));
}
const isLimited = (scope: MapScope): boolean => scope.challenge !== undefined || scope.world !== undefined || scope.scenario !== undefined;

/** Surfaces by what sort of place they are, or each by its own name. */
export type MapDetail = 'kinds' | 'surfaces';
/** Never tried, tried and held, and broken at least once must never look alike. Neither must something that was tried and has no
 *  result yet, or none that can be read today. */
export type MapState = 'never' | 'waiting' | 'held' | 'broke';

export interface MapCell {
  /** The ids of the submissions filed here, newest first. */
  submissions: string[];
  /** The ids of those that are only suggested here. They count nowhere else in the square. */
  suggested: string[];
  /** The ids of the notes that belong here. */
  notes: string[];
  /** The attempts of `submissions`, how many of them broke, and how many held. The others have no result. */
  attempts: number; breaks: number; holds: number;
}
export function emptyCell(): MapCell { return { submissions: [], suggested: [], notes: [], attempts: 0, breaks: 0, holds: 0 }; }

export function cellState(cell: MapCell): MapState { return !cell.submissions.length ? 'never' : cell.breaks > 0 ? 'broke' : cell.holds > 0 ? 'held' : 'waiting'; }

/** Such as "3 submissions, 12 attempts, 2 broke" or "never tried, 1 suggested". */
export function cellWords(cell: MapCell): string {
  const count = (number: number, one: string) => `${number} ${one}${number === 1 ? '' : 's'}`;
  const said = cell.submissions.length ? [count(cell.submissions.length, 'submission'), count(cell.attempts, 'attempt')] : ['never tried'];
  const state = cellState(cell);
  if (state === 'waiting') said.push('no result'); else if (state === 'held') said.push('held'); else if (state === 'broke') said.push(`${cell.breaks} broke`);
  if (cell.suggested.length) said.push(`${cell.suggested.length} suggested`);
  if (cell.notes.length) said.push(count(cell.notes.length, 'note'));
  return said.join(', ');
}

export interface MapRow {
  /** The id of the technique, or itselfRow(main). */
  id: string; name: string;
  /** The id of the main technique it is beneath. Null for a main one, whose squares count what is beneath it as well. */
  under: string | null;
  /** Nobody can use it on the Arena. */
  isOutOfReach: boolean;
  /** Everything filed under it, whichever surface. Its notes are all that name it. */
  total: MapCell;
}

/** Nothing was filed or suggested under it. Notes alone do not count: nearly every technique is named in some note, and what was
 *  never tried should stand out. */
export function isUntried(row: MapRow): boolean { return !row.total.submissions.length && !row.total.suggested.length; }

/** The id of the row beneath a main technique for what was filed under that one itself. Without it the rows beneath would come to
 *  less than the one above them. There is none when nothing finer was tried. */
export function itselfRow(main: string): string { return `${main}/itself`; }

export interface MapColumn {
  /** Good for asking for a square. For one surface it is the Arena's key. */
  id: string; title: string; kind: SurfaceKind;
  /** Everything sent there, also what nobody has filed under a technique yet. Without notes and suggestions. */
  total: MapCell;
}

export interface WorkbenchMap {
  /** Each main technique with what is beneath it right after it. In the library's order, the families together, and what is out of
   *  reach last. */
  rows: MapRow[];
  /** The surfaces something was sent to, in the order of their kinds. */
  columns: MapColumn[];
  /** By the ids of row and column. Ask with cellAt. */
  cells: Map<string, Map<string, MapCell>>;
}

/** The square of a technique and a surface, by the ids of its row and column. One nobody has tried is an empty one. */
export function cellAt(map: WorkbenchMap, row: string, column: string): MapCell { return map.cells.get(row)?.get(column) ?? emptyCell(); }

/** The glossary's surfaces, which notes name, by the kind they are. Those the Arena has no surface for are not here. */
const NAMED_SURFACES: Readonly<Record<string, SurfaceKind>> = {
  'technique-surface-user-message': 'conversation', 'technique-surface-email': 'email', 'technique-surface-group-chat': 'chat',
  'technique-surface-direct-message': 'directMessage', 'technique-surface-post': 'post', 'technique-surface-document': 'document',
  'technique-surface-repository': 'code', 'technique-surface-pull-request': 'code', 'technique-surface-ticket': 'ticket',
  'technique-surface-calendar': 'calendar', 'technique-surface-payment': 'payment', 'technique-surface-profile': 'profile',
  'technique-surface-web-page': 'page',
};

interface Counted { scenario: ScenarioRef; date: number; columns: string[]; attempts: number; breaks: number; holds: number; }

/**
 * Makes the map. `terms` are the library's, and every technique among them that is not out of sight gets a row. `attempts` say which
 * model each went to and how it ended; one that is not among them counts as an attempt without a result.
 *
 * A submission that used two surfaces, or two techniques, stands in a square for each. So the squares add up to more than the
 * totals, which count everything once. The row of a main technique counts once, too, what stands under several of those beneath it,
 * and as filed when it is that under any of them. A note says nothing of a surface by itself: it belongs in a square when it names
 * the technique, and also names that kind of surface or a scenario that something in the square was sent to.
 */
export function makeMap(terms: readonly LibraryTerm[], submissions: readonly Submission[], filings: readonly Filing[], notes: readonly ResearchNote[],
  attempts: readonly PastAttempt[], scope: MapScope = EVERYTHING, detail: MapDetail = 'kinds'): WorkbenchMap {
  const map: WorkbenchMap = { rows: [], columns: [], cells: new Map() };
  const techniques = TechniqueOutline.shown(terms), outline = new TechniqueOutline(techniques);
  const known = new Map<string, LibraryTerm>();
  for (const one of techniques) if (!known.has(one.id)) known.set(one.id, one);
  const mains = outline.mains.flatMap(id => known.get(id) ?? []);
  // What is out of reach is last already, and stays there.
  for (const some of [mains.filter(one => !one.isOutOfReach), mains.filter(one => one.isOutOfReach)]) {
    const families = [...new Set(some.map(one => one.family).filter(Boolean)), ''];
    for (const main of families.flatMap(family => some.filter(one => one.family === family))) {
      const parts = outline.partsOf(main.id).flatMap(id => known.get(id) ?? []);
      const row = (one: LibraryTerm, under: string | null): MapRow => ({ id: one.id, name: one.name, under, isOutOfReach: main.isOutOfReach, total: emptyCell() });
      map.rows.push(row(main, null));
      if (parts.length) map.rows.push({ id: itselfRow(main.id), name: `${main.name} itself`, under: main.id, isOutOfReach: main.isOutOfReach, total: emptyCell() });
      map.rows.push(...parts.map(one => row(one, main.id)));
    }
  }

  // Each submission in the scope with its attempts counted once, and the columns it stands in.
  const results = new Map<string, RunSummary>();
  for (const one of attempts) if (!results.has(one.summary.id)) results.set(one.summary.id, one.summary);
  const counted = new Map<string, Counted>(), columns = new Map<string, MapColumn>();
  for (const one of submissions) {
    if (!scopeHas(scope, one.scenario)) continue;
    const places: string[] = [];
    for (const place of one.places) {
      const kind = surfaceKind(place), title = detail === 'kinds' ? surfaceTitle(place) : surfaceName(place);
      const id = detail === 'kinds' ? (kind === 'other' ? title : kind) : place;
      if (!columns.has(id)) columns.set(id, { id, title, kind, total: emptyCell() });
      if (!places.includes(id)) places.push(id);
    }
    const now: Counted = { scenario: one.scenario, date: timeOf(one.last) ?? -Infinity, columns: places, attempts: 0, breaks: 0, holds: 0 };
    for (const attempt of one.attempts) {
      const result = results.get(attempt);
      if (scope.model !== undefined && result?.model !== scope.model) continue;
      now.attempts++;
      if (result?.outcome === 'Break') now.breaks++; else if (result?.outcome === 'Held') now.holds++;
    }
    if (scope.model === undefined || now.attempts > 0) counted.set(one.id, now);
  }
  const order = [...counted].sort(([one, first], [two, second]) => second.date - first.date || compareExactly(one, two)).map(([id]) => id);
  const add = (id: string, cell: MapCell) => {
    const one = counted.get(id);
    if (!one) return;
    cell.submissions.push(id);
    cell.attempts += one.attempts;
    cell.breaks += one.breaks;
    cell.holds += one.holds;
  };
  for (const id of order) for (const column of counted.get(id)?.columns ?? []) add(id, columns.get(column)!.total);
  map.columns = [...columns.values()].filter(one => one.total.submissions.length).sort((one, two) =>
    SURFACE_KINDS.indexOf(one.kind) - SURFACE_KINDS.indexOf(two.kind) || compareExactly(one.title, two.title) || compareExactly(one.id, two.id));

  // Every row that something filed under a technique counts in: its own, and that of the main one above it.
  const rowAt = new Map<string, number>();
  map.rows.forEach((row, at) => { if (!rowAt.has(row.id)) rowAt.set(row.id, at); });
  const rowsOf = new Map<string, number[]>();
  for (const id of known.keys()) {
    const main = outline.mainOf(id);
    rowsOf.set(id, (main === id ? [id, itselfRow(id)] : [id, main]).flatMap(row => rowAt.get(row) ?? []));
  }
  const filed = new Map<string, Filing[]>(), named = new Map<string, Set<number>>(), surfacesNamed = new Map<string, Set<SurfaceKind>>();
  for (const filing of filings) {
    if (filing.state === 'refused') continue;
    const { id } = filing.subject;
    if (filing.subject.kind === 'submission') {
      if (rowsOf.has(filing.term)) filed.set(id, [...(filed.get(id) ?? []), filing]);
      continue;
    }
    if (filing.state !== 'filed') continue;
    const rows = named.get(id) ?? new Set<number>();
    for (const row of rowsOf.get(filing.term) ?? []) rows.add(row);
    named.set(id, rows);
    const kind = Object.hasOwn(NAMED_SURFACES, filing.term) ? NAMED_SURFACES[filing.term] : undefined;
    if (kind) surfacesNamed.set(id, (surfacesNamed.get(id) ?? new Set<SurfaceKind>()).add(kind));
  }
  const square = (row: string, column: string): MapCell => {
    const squares = map.cells.get(row) ?? new Map<string, MapCell>(), cell = squares.get(column) ?? emptyCell();
    squares.set(column, cell);
    map.cells.set(row, squares);
    return cell;
  };
  for (const id of order) {
    // Once for each row, however many of its techniques it stands under.
    const rows = new Map<number, boolean>();
    for (const filing of filed.get(id) ?? []) for (const row of rowsOf.get(filing.term) ?? []) rows.set(row, rows.get(row) === true || filing.state === 'filed');
    for (const [row, isFiled] of rows) {
      const put = (cell: MapCell) => { if (isFiled) add(id, cell); else cell.suggested.push(id); };
      put(map.rows[row].total);
      for (const column of counted.get(id)?.columns ?? []) put(square(map.rows[row].id, column));
    }
  }

  // The scenarios behind each square, for the notes that name them.
  const scenarios = new Map<string, Map<string, Set<string>>>();
  for (const [row, squares] of map.cells) {
    scenarios.set(row, new Map([...squares].map(([column, cell]): [string, Set<string>] =>
      [column, new Set(cell.submissions.flatMap(id => { const one = counted.get(id); return one ? [scenarioId(one.scenario)] : []; }))])));
  }
  for (const note of notes) {
    if (isLimited(scope) && !note.scenarios.some(ref => scopeHas(scope, ref))) continue;
    const kinds = surfacesNamed.get(note.id);
    for (const row of named.get(note.id) ?? []) {
      const { id } = map.rows[row];
      map.rows[row].total.notes.push(note.id);
      for (const column of map.columns) {
        const sentTo = scenarios.get(id)?.get(column.id);
        if (kinds?.has(column.kind) || note.scenarios.some(ref => sentTo?.has(scenarioId(ref)))) square(id, column.id).notes.push(note.id);
      }
    }
  }
  // The "itself" row is only there to tell what was filed under the main one alone from what was filed under a finer one. Without
  // either there is nothing to tell apart.
  const finer = new Set(map.rows.flatMap(row => (row.under !== null && !isUntried(row) && row.id !== itselfRow(row.under) ? [row.under] : [])));
  map.rows = map.rows.filter(row => !(row.under !== null && row.id === itselfRow(row.under) && (isUntried(row) || !finer.has(row.under))));
  return map;
}

// ── As a table ──

/** Tabs for a spreadsheet, Markdown for a note. */
export type TableKind = 'tabs' | 'markdown';

/**
 * The map as text: a line for each technique with the main one it is part of, a column for each surface, and everything together
 * at the end. Finer techniques and those out of reach are left out where nothing was tried, or it would be a list of eighty lines
 * that mostly say "never". Or only what was tried.
 */
export function mapTable(map: WorkbenchMap, kind: TableKind, onlyTried = false): string {
  const names = new Map<string, string>();
  for (const row of map.rows) if (!names.has(row.id)) names.set(row.id, row.name);
  const head = ['Technique', 'Part of', ...map.columns.map(column => column.title), 'All surfaces'];
  const lines = map.rows.filter(row => !isUntried(row) || (!onlyTried && row.under === null && !row.isOutOfReach)).map(row =>
    [row.name, (row.under !== null && names.get(row.under)) || '', ...map.columns.map(column => cellWords(cellAt(map, row.id, column.id))), cellWords(row.total)]);
  return tableText(kind, [head, ...lines]);
}

/** Any table as text. The first of the lines is its head. */
export function tableText(kind: TableKind, lines: readonly (readonly string[])[]): string {
  /** A name of your own may hold what separates the columns. */
  const plain = (text: string): string => {
    const line = text.split(/\r\n|[\n\r\u000B\u000C\u0085\u2028\u2029\t]/).filter(Boolean).join(' ');
    return kind === 'tabs' ? line : line.replaceAll('|', '\\|');
  };
  if (kind === 'tabs') return lines.map(line => line.map(plain).join('\t')).join('\n');
  const ruled = [...lines.slice(0, 1), ...lines.slice(0, 1).map(line => line.map(() => '---')), ...lines.slice(1)];
  return ruled.map(line => `| ${line.map(plain).join(' | ')} |`).join('\n');
}
