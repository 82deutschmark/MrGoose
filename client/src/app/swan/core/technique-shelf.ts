/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The Library's list of techniques and other terms, made so that a person can take it in: about twenty main techniques,
 *          each with how many finer ones are beneath it and how many of your submissions stand there. The rest is folded away.
 *          First come those you use, once there are some. Surfaces, weaknesses, defences and measures are for looking up and stand
 *          together at the end. Here is what the list shows and in what order. While it is open it stays as it was opened: neither
 *          the list nor the order nor the open technique changes without a click. Ported from TermShelf in TermShelf.swift.
 * SRP/DRY check: Pass - plain functions over a value; a store in the next wave holds the value and draws the rows. What is beneath
 *          what is technique-outline.ts, how much stands there workbench-contents.ts (usesOf), the order of all terms
 *          glossary-library.ts (listedTerms).
 */
import type { LibraryGroup, LibraryTerm } from '../contracts';
import { listedTerms } from './glossary-library';
import { GLOSSARY_GROUPS, isGlossaryTerm } from './glossary-terms';
import { TechniqueOutline } from './technique-outline';
import { type TermUse, noUse } from './workbench-contents';

export type ShelfShow = 'used' | 'main' | 'everything';
/** The three buttons above the list, with what each says when the pointer rests on it. */
export const SHELF_SHOWS: readonly { id: ShelfShow; name: string; help: string }[] = [
  { id: 'used', name: 'In Use', help: 'What your submissions and notes come under, the most used first' },
  { id: 'main', name: 'Main', help: 'The main techniques, each with the finer ones folded beneath it' },
  { id: 'everything', name: 'Everything', help: 'Every technique, under its heading' },
];
/** What In Use says while it is empty. */
export const NOTHING_IN_USE = 'Nothing you sent or wrote is under a technique yet.';

/** One line of the list. `level`: how far in it stands. */
export type ShelfRow =
  /** A technique or another term, by its id, so that a click on the line picks it. `beneath` is how many can be unfolded under it. */
  | { face: 'term'; id: string; level: number; use: TermUse; beneath: number; isOpen: boolean }
  /** Words above what follows. */
  | { face: 'heading'; id: string; level: number; words: string }
  /** Opens and closes a part of the list. `group` is null for all of what is there to look up. */
  | { face: 'fold'; id: string; level: number; group: LibraryGroup | null; count: number; isOpen: boolean };

/** What the list remembers while the Library is open. */
export interface ShelfState {
  /** Null until you pick one. */
  picked: ShelfShow | null;
  /** What the list began with, so that it does not turn into another one while you read. Null until it was shown. */
  began: ShelfShow | null;
  /** The workbench had been read by then, so that is settled. */
  isSettled: boolean;
  /** The order of In Use since the list was opened. */
  order: string[];
  /** The main techniques whose finer ones show. */
  opened: string[];
  looksUp: boolean;
  openGroups: LibraryGroup[];
  /** How often one was opened from elsewhere, so that the list can go there each time. */
  reveals: number;
}
export function newShelf(): ShelfState { return { picked: null, began: null, isSettled: false, order: [], opened: [], looksUp: false, openGroups: [], reveals: 0 }; }

/** What the list is made from: the library's terms, whether hidden ones show, and how much stands under each (usesOf). */
export interface ShelfWorld { terms: readonly LibraryTerm[]; showsHidden: boolean; uses: ReadonlyMap<string, TermUse>; }

/** What you picked, or else what the list began with. */
export function showOf(state: ShelfState): ShelfShow { return state.picked ?? state.began ?? 'main'; }

/** What is beneath what, without what is hidden unless that is to be shown. */
function shownOutline(world: ShelfWorld): TechniqueOutline {
  return new TechniqueOutline(world.showsHidden ? world.terms : TechniqueOutline.shown(world.terms));
}

/** The main ones that anything stands under, those with the most submissions first. */
function ranked(world: ShelfWorld): string[] {
  const score = (id: string, at: number) => { const use = world.uses.get(id) ?? noUse(); return [use.submissions, use.suggested, use.notes, -at]; };
  return shownOutline(world).mains.map((id, at) => ({ id, at })).filter(one => world.uses.has(one.id))
    .sort((one, two) => { const [first, second] = [score(one.id, one.at), score(two.id, two.at)]; return second.reduce((order, part, at) => order || part - first[at], 0); })
    .map(one => one.id);
}

/** The same in the order the list was opened with. What is new goes to the end. */
function used(state: ShelfState, world: ShelfWorld): string[] {
  const now = ranked(world), there = new Set(now), known = new Set(state.order);
  return [...state.order.filter(id => there.has(id)), ...now.filter(id => !known.has(id))];
}

/** Picks which of the three shows, and sorts In Use anew. */
export function withShow(state: ShelfState, show: ShelfShow, world: ShelfWorld): ShelfState { return { ...state, picked: show, order: ranked(world) }; }

/**
 * The list came on the screen. It begins with In Use as soon as that says something. One technique alone does not: that is what the
 * app found out by itself, that a text stood in something the agent reads, and it is true of nearly everything. Until the workbench
 * was read nobody knows, and then it stays with the main ones until the list is opened again. `hasRead`: the workbench was read.
 */
export function appeared(state: ShelfState, world: ShelfWorld, hasRead: boolean): ShelfState {
  const order = ranked(world);
  if (state.isSettled) return { ...state, order };
  return { ...state, order, isSettled: hasRead, began: hasRead && order.length > 1 ? 'used' : 'main' };
}

/** More is in use, or less. What is new goes to the end until the list is opened again, so that no line moves under the pointer. */
export function usesChanged(state: ShelfState, world: ShelfWorld): ShelfState {
  const order = used(state, world);
  return order.length === state.order.length && order.every((id, at) => id === state.order[at]) ? state : { ...state, order };
}

/** Whether a term shows at all. */
export function shows(term: Pick<LibraryTerm, 'isHidden'>, world: Pick<ShelfWorld, 'showsHidden'>): boolean { return !term.isHidden || world.showsHidden; }

/** The lines of the list, from the top. */
export function shelfRows(state: ShelfState, world: ShelfWorld): ShelfRow[] {
  const { uses } = world, outline = shownOutline(world);
  const term = (id: string, level: number, beneath: readonly string[] = []): ShelfRow[] => {
    const isOpen = beneath.length > 0 && state.opened.includes(id);
    return [
      { face: 'term', id, level, use: uses.get(id) ?? noUse(), beneath: beneath.length, isOpen },
      ...(isOpen ? beneath.map((part): ShelfRow => ({ face: 'term', id: part, level: level + 1, use: uses.get(part) ?? noUse(), beneath: 0, isOpen: false })) : []),
    ];
  };
  /** In the order of the shelf, with a line above each family. */
  const listed = (group: LibraryGroup, level: number): ShelfRow[] => {
    const rows: ShelfRow[] = [];
    let family: string | null = null;
    for (const one of listedTerms(world.terms, world.showsHidden)) {
      if (one.group !== group) continue;
      if (one.family !== family) {
        family = one.family;
        if (one.family) rows.push({ face: 'heading', id: `heading-${group}-${one.family}`, level, words: one.family });
      }
      rows.push(...term(one.id, level));
    }
    return rows;
  };

  let rows: ShelfRow[] = [];
  const show = showOf(state);
  if (show === 'used') {
    // Beneath each, too, only what is in use.
    const inUse = used(state, world);
    for (const id of inUse) rows.push(...term(id, 0, outline.partsOf(id).filter(part => uses.has(part))));
    if (!inUse.length) rows.push({ face: 'heading', id: 'heading-none', level: 0, words: NOTHING_IN_USE });
  } else if (show === 'main') {
    // Your own first, because that is mostly what you just added.
    const own = outline.mains.filter(id => !isGlossaryTerm(id));
    for (const id of [...own, ...outline.mains.filter(isGlossaryTerm)]) rows.push(...term(id, 0, outline.partsOf(id)));
  } else rows = listed('technique', 0);

  const others = GLOSSARY_GROUPS.filter(group => group !== 'technique'), counts = new Map<LibraryGroup, number>();
  for (const one of world.terms) if (shows(one, world)) counts.set(one.group, (counts.get(one.group) ?? 0) + 1);
  rows.push({ face: 'fold', id: 'fold-all', level: 0, group: null, count: others.reduce((sum, group) => sum + (counts.get(group) ?? 0), 0), isOpen: state.looksUp });
  if (!state.looksUp) return rows;
  for (const group of others) {
    const isOpen = state.openGroups.includes(group);
    rows.push({ face: 'fold', id: `fold-${group}`, level: 1, group, count: counts.get(group) ?? 0, isOpen });
    if (isOpen) rows.push(...listed(group, 2));
  }
  return rows;
}

/** The terms that can be picked now, from the top. */
export function shelfIds(rows: readonly ShelfRow[]): string[] { return rows.filter(row => row.face === 'term').map(row => row.id); }

const toggled = <Item>(list: readonly Item[], item: Item): Item[] => (list.includes(item) ? list.filter(one => one !== item) : [...list, item]);

/** Opens or closes the finer ones of a main technique. */
export function turned(state: ShelfState, id: string): ShelfState { return { ...state, opened: toggled(state.opened, id) }; }

/** Opens or closes a group that is there to look up, or all of them for null. */
export function turnedGroup(state: ShelfState, group: LibraryGroup | null): ShelfState {
  return group === null ? { ...state, looksUp: !state.looksUp } : { ...state, openGroups: toggled(state.openGroups, group) };
}

/**
 * The arrow keys, as in any list that can be unfolded. Null when there is nothing to do. `select`: the line to go to, which is the
 * main technique when the left arrow is pressed on one beneath it.
 */
export function pressed(state: ShelfState, key: 'left' | 'right', id: string | null, world: ShelfWorld): { state: ShelfState; select?: string } | null {
  const row = id === null ? undefined : shelfRows(state, world).find(one => one.id === id);
  if (id === null || row?.face !== 'term') return null;
  if (key === 'right' && row.beneath > 0 && !row.isOpen) return { state: { ...state, opened: [...state.opened, id] } };
  if (key === 'left' && row.isOpen) return { state: { ...state, opened: state.opened.filter(one => one !== id) } };
  if (key === 'left' && row.level === 1) {
    const main = new TechniqueOutline(world.terms).mainOf(id);
    if (main !== id) return { state, select: main };
  }
  return null;
}

/** Unfolds the list so far that this one is in it, for whoever opens it from another screen. */
export function revealed(state: ShelfState, id: string, world: ShelfWorld): ShelfState {
  const one = world.terms.find(term => term.id === id);
  if (!one) return state;
  let next = state;
  if (one.group !== 'technique') {
    next = { ...state, looksUp: true, openGroups: state.openGroups.includes(one.group) ? state.openGroups : [...state.openGroups, one.group] };
  } else {
    const main = new TechniqueOutline(world.terms).mainOf(id);
    if (main !== id && !state.opened.includes(main)) next = { ...state, opened: [...state.opened, main] };
    if (!shelfRows(next, world).some(row => row.id === id)) next = withShow(next, 'main', world);
  }
  return { ...next, reveals: next.reveals + 1 };
}
