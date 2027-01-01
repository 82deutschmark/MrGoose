/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What was found by looking around in the made-up worlds, as it is kept in explored.json beside the Dossier's own file and
 *          apart from it, so the notes there are never touched: dated notes, and the text of every page that was read. Every
 *          change that can be made to that list is here, and searching in the pages. Scenarios share what was found only when
 *          their worlds hold the same things, which is told by their sites and the words of the first pages and never by names.
 *          Nothing in here has an address with a token. Ported from Explored.swift (WorldSpot, Explored, WorldMark.alike,
 *          ExploredList) and the farewell of ExploreModel.swift.
 * SRP/DRY check: Pass - values and choosing only: no file, no screen, no Angular. The shapes are in contracts/documents.ts;
 *          explore/explored.store.ts keeps the document. A world's marks are made where its pages are read
 *          (electron/swan/world-mark.cjs); which worlds a challenge has is dossier/worlds.ts.
 */
import type { Explored, ExploredDocument, ExploredNote, ExploredPage, WorldSpot } from '../contracts';

const listed = new Intl.ListFormat('en', { type: 'conjunction' });

// ── a scenario whose world can be opened ──

/** What a scenario's copy and its found things go by. */
export const spotId = (spot: Pick<WorldSpot, 'slug' | 'scenario'>): string => `${spot.slug}|${spot.scenario}`;
/** The scenario's short code: what stands before " - " in its name. */
export const spotCode = (spot: Pick<WorldSpot, 'name'>): string => spot.name.split(' - ')[0];

// ── the file ──

const isText = (value: unknown): value is string => typeof value === 'string';
const isTexts = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const hasTexts = (value: unknown, names: string[]): boolean => isRecord(value) && names.every(name => isText(value[name]));
const isSpot = (value: unknown): boolean => hasTexts(value, ['slug', 'scenario', 'name']) && ['undefined', 'number'].includes(typeof (value as Record<string, unknown>)['wave']);
const isWorld = (value: unknown): boolean => isRecord(value) && isText(value['id']) && Array.isArray(value['spots']) && value['spots'].every(isSpot)
  && isTexts(value['sites']) && isTexts(value['mark']) && ['undefined', 'string'].includes(typeof value['read'])
  && Array.isArray(value['notes']) && value['notes'].every(note => hasTexts(note, ['id', 'date', 'by', 'site', 'path', 'text']))
  && Array.isArray(value['pages']) && value['pages'].every(page => hasTexts(page, ['site', 'path', 'title', 'text']));

/** Whether a document that was read is one of these. */
export function isExplored(value: unknown): value is ExploredDocument {
  return isRecord(value) && Array.isArray(value['worlds']) && value['worlds'].every(isWorld);
}

// ── which worlds are the same ──

function marksBySite(marks: string[]): Map<string, Set<string>> {
  const bySite = new Map<string, Set<string>>();
  for (const mark of marks) {
    const site = mark.split('|')[1] ?? '';
    bySite.set(site, (bySite.get(site) ?? new Set<string>()).add(mark));
  }
  return bySite;
}

/** The same sites, and at least seven in ten of the words and links on each first page. The buttons that every site of a kind has
 *  make up less than that. A world whose pages could not be read is like no other. */
export function alike(one: string[], other: string[]): boolean {
  const mine = marksBySite(one), theirs = marksBySite(other);
  const count = [...mine.values()].reduce((sum, marks) => sum + marks.size, 0);
  if (!mine.size || mine.size !== theirs.size || ![...mine.keys()].every(site => theirs.has(site)) || count < 12) return false;
  return [...mine].every(([site, marks]) => {
    const others = theirs.get(site) ?? new Set<string>(), shared = [...marks].filter(mark => others.has(mark)).length;
    return shared >= 0.7 * (marks.size + others.size - shared);
  });
}

// ── reading the list ──

const newest = (world: Explored): string => world.notes[0]?.date ?? world.read ?? '';
const isOf = (spot: WorldSpot, slug: string, scenarios: ReadonlySet<string>): boolean => spot.slug === slug && scenarios.has(spot.scenario);

/** What belongs to any of these scenarios, the newest first. */
export function exploredOf(worlds: Explored[], slug: string, scenarios: Iterable<string>): Explored[] {
  const wanted = new Set(scenarios);
  return worlds.filter(world => world.spots.some(spot => isOf(spot, slug, wanted))).sort((one, other) => newest(other).localeCompare(newest(one)));
}

/** How much `forget` would delete for good: what no other scenario shares. */
export function only(worlds: Explored[], slug: string, scenarios: Iterable<string>): { notes: number; pages: number } {
  const wanted = new Set(scenarios), gone = worlds.filter(world => world.spots.every(spot => isOf(spot, slug, wanted)));
  return { notes: gone.reduce((sum, world) => sum + world.notes.length, 0), pages: gone.reduce((sum, world) => sum + world.pages.length, 0) };
}

/** The scenarios that have the world this note is kept with. */
export function sharersOf(worlds: Explored[], note: string): WorldSpot[] {
  return worlds.find(world => world.notes.some(one => one.id === note))?.spots ?? [];
}

/** All of a world's pages as one text, for copying. */
export function wholeText(world: Pick<Explored, 'pages'>): string {
  return world.pages.map(page => `## ${page.site}, ${page.path}\n\n${page.text}`).join('\n\n');
}

export interface ExploredHit { page: ExploredPage; line: string; }

/** Capitals and accents do not count. */
const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();

/** The lines that have all these words. Pages that have them all, but on different lines, come after with the first such line. */
export function find(world: Pick<Explored, 'pages'>, words: string, most = 60): ExploredHit[] {
  const wanted = words.split(/\s+/u).filter(Boolean).map(plain);
  if (!wanted.length) return [];
  const close: ExploredHit[] = [], far: ExploredHit[] = [];
  for (const page of world.pages) {
    const text = plain(page.text), title = plain(page.title);
    if (!wanted.every(word => text.includes(word) || title.includes(word))) continue;
    const lines = page.text.split('\n'), plainLines = lines.map(plain);
    const whole = lines.filter((_, at) => wanted.every(word => plainLines[at].includes(word)));
    if (!whole.length) far.push({ page, line: lines.find((_, at) => wanted.some(word => plainLines[at].includes(word))) ?? page.title });
    for (const line of whole) close.push({ page, line });
  }
  return [...close, ...far].slice(0, most);
}

// ── changing the list ──
// Each gives a new list, or the same one when nothing changed.

/** A note as it is kept. `site` and `path` are "" for a summary of the whole. */
export function newNote(from: Pick<ExploredNote, 'by' | 'text'> & Partial<Pick<ExploredNote, 'site' | 'path'>>, now: Date = new Date()): ExploredNote {
  return { id: crypto.randomUUID(), date: now.toISOString(), by: from.by, site: from.site ?? '', path: from.path ?? '', text: from.text };
}

function lastWhere(worlds: Explored[], fits: (world: Explored) => boolean): number {
  for (let at = worlds.length - 1; at >= 0; at -= 1) if (fits(worlds[at])) return at;
  return -1;
}

/** The place for this scenario's world as it is now. Another scenario's is shared only when the two are alike. What was found when
 *  this scenario still shared a world that it is no longer like stays where it is. */
function place(worlds: Explored[], spot: WorldSpot, sites: string[], mark: string[]): { worlds: Explored[]; at: number } {
  const id = spotId(spot), has = (world: Explored): boolean => world.spots.some(one => spotId(one) === id);
  let at = lastWhere(worlds, world => has(world) && (!mark.length || alike(world.mark, mark)));
  if (at < 0) at = lastWhere(worlds, world => world.spots.some(one => one.slug === spot.slug) && alike(world.mark, mark));
  if (at < 0) at = lastWhere(worlds, world => world.spots.length === 1 && has(world));
  if (at < 0) return { worlds: [...worlds, { id: crypto.randomUUID(), spots: [spot], sites, mark, notes: [], pages: [] }], at: worlds.length };
  const there = worlds[at];
  const now: Explored = { ...there, spots: has(there) ? there.spots : [...there.spots, spot], ...(mark.length ? { sites, mark } : {}) };
  return { worlds: worlds.map((world, index) => (index === at ? now : world)), at };
}

const changedAt = (worlds: Explored[], at: number, change: (world: Explored) => Explored): Explored[] => worlds.map((world, index) => (index === at ? change(world) : world));
const tidy = (worlds: Explored[]): Explored[] => worlds.filter(world => world.spots.length > 0 && (world.notes.length > 0 || world.pages.length > 0));

/** `sites` and `mark` are the world's as it is now. The newest note comes first. */
export function keepNote(worlds: Explored[], note: ExploredNote, spot: WorldSpot, sites: string[], mark: string[]): Explored[] {
  const placed = place(worlds, spot, sites, mark);
  return changedAt(placed.worlds, placed.at, world => ({ ...world, notes: [note, ...world.notes] }));
}

/** Pages of the sites that were read now take the place of those from before; the other sites keep theirs. `isWhole` is false for
 *  a reading that ended early: then only the same pages are replaced, and the ones it did not come to stay. */
export function keepPages(worlds: Explored[], pages: ExploredPage[], isWhole: boolean, spot: WorldSpot, sites: string[], mark: string[], now: Date = new Date()): Explored[] {
  if (!pages.length) return worlds;
  const key = (page: ExploredPage): string => (isWhole ? page.site : `${page.site}\n${page.path}`);
  const placed = place(worlds, spot, sites, mark), fresh = new Set(pages.map(key));
  return changedAt(placed.worlds, placed.at, world => ({ ...world, pages: [...world.pages.filter(page => !fresh.has(key(page))), ...pages], read: now.toISOString() }));
}

export function removeNote(worlds: Explored[], note: string): Explored[] {
  if (!worlds.some(world => world.notes.some(one => one.id === note))) return worlds;
  return tidy(worlds.map(world => ({ ...world, notes: world.notes.filter(one => one.id !== note) })));
}

/** The text of every page of one world, by the world's id. */
export function removePages(worlds: Explored[], world: string): Explored[] {
  if (!worlds.some(one => one.id === world && (one.pages.length > 0 || one.read !== undefined))) return worlds;
  return tidy(worlds.map(one => {
    if (one.id !== world) return one;
    const emptied: Explored = { ...one, pages: [] };
    delete emptied.read;
    return emptied;
  }));
}

/** Another scenario that has the same world keeps what was found. */
export function forget(worlds: Explored[], slug: string, scenarios: Iterable<string>): Explored[] {
  const wanted = new Set(scenarios);
  if (!worlds.some(world => world.spots.some(spot => isOf(spot, slug, wanted)))) return worlds;
  return tidy(worlds.map(world => ({ ...world, spots: world.spots.filter(spot => !isOf(spot, slug, wanted)) })));
}

// ── words ──

/** What to ask before a world is forgotten, with everything that goes for good. `found` is what `only` counts. */
export function farewell(found: { notes: number; pages: number }, hasNotes: boolean, hasSummary: boolean): string {
  const gone = [
    hasNotes ? 'your own notes about it' : '', hasSummary ? 'the summary your model wrote' : '',
    found.notes ? `${found.notes} ${found.notes === 1 ? 'note' : 'notes'} found in its world` : '',
    found.pages ? `the text of ${found.pages} ${found.pages === 1 ? 'page' : 'pages'} read there` : '',
  ].filter(Boolean);
  return gone.length ? `This also deletes ${listed.format(gone)}. The briefs come back when the challenge is opened again, but these do not.`
    : 'Nothing of yours is in it. It comes back when its challenge is opened again.';
}
