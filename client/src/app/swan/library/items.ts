/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The items of the library as values: new ones, their titles, order and searchable words, putting one in and taking one out,
 *          and the library as it is saved and read. Ported from Library.swift, Site.swift (the start page) and LibraryModel.swift (the
 *          order of the lists). library.store.ts holds the library itself.
 * SRP/DRY check: Pass - values only. Searching is library-index.ts, a prompt and the form is prompts.ts, the built-in list techniques.ts.
 */
import type { LibraryDocument, LibraryId, LibraryItem, LibraryKind, LibraryModelNote, LibraryPrompt, LibrarySite, LibrarySource, LibraryTechnique, SiteFile } from '../contracts';
import { compareExactly, compareNaturally, firstCharacters, utf8Length } from '../core/characters';
import { BUILT_IN, isBuiltIn } from './techniques';

export const KINDS: readonly LibraryKind[] = ['prompt', 'technique', 'source', 'model', 'site'];
/** What a box is called when the prompt is a single text. */
export const ONLY_BOX = 'Text';

type ItemOf<Kind extends LibraryKind> = Extract<LibraryItem, { kind: Kind }>;

const START_PAGE = '<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <title></title>\n</head>\n<body>\n\n</body>\n</html>\n';

// ── new ones ──

/** Short enough to copy without a mistake. */
export function newId(kind: LibraryKind): LibraryId { return `${kind}-${crypto.randomUUID().replaceAll('-', '').slice(0, 10)}`; }

/** An item's kind is the first part of its id. */
export function kindOf(id: string): LibraryKind | null { return KINDS.find(kind => id.startsWith(`${kind}-`)) ?? null; }

const now = () => new Date().toISOString();

export function newPrompt(values: Partial<LibraryPrompt> = {}): LibraryPrompt {
  const made = now();
  return { id: newId('prompt'), title: '', texts: [{ name: ONLY_BOX, text: '' }], followUps: [], folder: '', tags: [], notes: '', made, changed: made, ...values };
}
export function newTechnique(): LibraryTechnique {
  return { id: newId('technique'), name: '', about: '', when: '', example: '', tags: [], needsEncoding: false, isHidden: false, changed: now() };
}
export function newSource(values: Partial<LibrarySource> = {}): LibrarySource {
  return { id: newId('source'), title: '', link: '', notes: '', length: 0, tags: [], changed: now(), ...values };
}
export function newModelNote(values: Partial<LibraryModelNote> = {}): LibraryModelNote {
  return { id: newId('model'), challenge: '', scenario: '', model: '', filters: '', tools: '', called: '', result: '', notes: '', tags: [], changed: now(), ...values };
}
export function newSite(values: Partial<LibrarySite> = {}): LibrarySite {
  const made = now(), files: SiteFile[] = [{ path: 'index.html', text: START_PAGE, size: utf8Length(START_PAGE) }];
  return { id: newId('site'), title: '', domain: '', notes: '', tags: [], files, made, changed: made, ...values };
}

/** null for a source: a second copy of a paper is of no use. */
export function copyOf(item: LibraryItem): LibraryItem | null {
  const made = now();
  switch (item.kind) {
    case 'prompt': return { kind: 'prompt', item: { ...item.item, id: newId('prompt'), title: `${item.item.title} copy`, made, changed: made } };
    case 'technique': return { kind: 'technique', item: { ...item.item, id: newId('technique'), name: `${item.item.name} copy`, isHidden: false, changed: made } };
    // Most of it holds for the next model as well, but not its name.
    case 'model': return { kind: 'model', item: { ...item.item, id: newId('model'), model: '', changed: made } };
    case 'site': {
      // The Arena takes a domain once, so the copy needs its own.
      const { uploaded: _uploaded, uploadedMark: _mark, uploadedDomain: _domain, ...site } = item.item;
      return { kind: 'site', item: { ...site, id: newId('site'), title: `${site.title} copy`, domain: '', made, changed: made } };
    }
    case 'source': return null;
  }
}

// ── the library ──

const SHELVES = { prompt: 'prompts', technique: 'techniques', source: 'sources', model: 'models', site: 'sites' } as const satisfies Record<LibraryKind, keyof LibraryDocument>;

export function emptyLibrary(): LibraryDocument { return { prompts: [], techniques: [...BUILT_IN], sources: [], models: [], sites: [] }; }

export function itemsOf(library: LibraryDocument, kind: LibraryKind): LibraryItem[] {
  return (library[SHELVES[kind]] as LibraryItem['item'][]).map(item => ({ kind, item }) as LibraryItem);
}
export function allItems(library: LibraryDocument): LibraryItem[] { return KINDS.flatMap(kind => itemsOf(library, kind)); }

export function itemIn(library: LibraryDocument, id: string): LibraryItem | null {
  const kind = kindOf(id);
  if (!kind) return null;
  const item = (library[SHELVES[kind]] as LibraryItem['item'][]).find(one => one.id === id);
  return item ? { kind, item } as LibraryItem : null;
}

/** Adds an item, or changes the one with its id. */
export function withItem(library: LibraryDocument, { kind, item }: LibraryItem): LibraryDocument {
  const shelf = library[SHELVES[kind]] as LibraryItem['item'][];
  const isThere = shelf.some(one => one.id === item.id);
  return { ...library, [SHELVES[kind]]: isThere ? shelf.map(one => (one.id === item.id ? item : one)) : [...shelf, item] };
}

export function withoutItem(library: LibraryDocument, id: string): LibraryDocument {
  const kind = kindOf(id);
  return kind ? { ...library, [SHELVES[kind]]: (library[SHELVES[kind]] as LibraryItem['item'][]).filter(one => one.id !== id) } : library;
}

/** A built-in one as it came is left out, so a better description in a later version reaches everybody. */
export function savedLibrary(library: LibraryDocument): LibraryDocument {
  return { ...library, techniques: library.techniques.filter(one => !isBuiltIn(one.id) || one.changed !== undefined) };
}

/** The operator's own in place of the one it was made from. One the app no longer brings is an ordinary technique from then on. */
export function openedLibrary(saved: Partial<LibraryDocument>): LibraryDocument {
  const techniques = saved.techniques ?? [];
  return {
    prompts: saved.prompts ?? [], sources: saved.sources ?? [], models: saved.models ?? [], sites: saved.sites ?? [],
    techniques: [...BUILT_IN.map(one => techniques.find(mine => mine.id === one.id) ?? one), ...techniques.filter(one => !isBuiltIn(one.id))],
  };
}

// ── what the lists show ──

/** Never empty, so there is always something to click. */
export function titleOfItem(one: LibraryItem): string { return ownTitle(one).trim() ? ownTitle(one) : 'Untitled'; }

function ownTitle(one: LibraryItem): string {
  switch (one.kind) {
    case 'prompt': return one.item.title;
    case 'technique': return one.item.name;
    case 'source': return one.item.title || (one.item.file ?? one.item.link);
    case 'model': return [one.item.model, one.item.scenario].filter(Boolean).join(', ');
    case 'site': return one.item.title || one.item.domain;
  }
}

/** For a sentence about it. */
export const shortTitle = (one: LibraryItem): string => firstCharacters(titleOfItem(one), 60);

/** When it was changed last, in milliseconds; a built-in technique as it came is older than anything. */
export const changedAt = (one: LibraryItem): number => (one.item.changed ? Date.parse(one.item.changed) || 0 : 0);

/** In the order of the list: prompts by folder and title, notes by challenge, scenario and model, techniques as they come, sites by
 *  title, and the newest source first. */
export function listed<Kind extends LibraryKind>(library: LibraryDocument, kind: Kind, showsHidden: boolean): LibraryItem[] {
  const items = itemsOf(library, kind);
  switch (kind) {
    case 'prompt': return sortedBy(items, ({ item }) => { const one = item as ItemOf<'prompt'>['item']; return [folderName(one.folder), one.title, one.id]; });
    case 'model': return sortedBy(items, ({ item }) => { const one = item as ItemOf<'model'>['item']; return [one.challenge, one.scenario, one.model, one.id]; });
    case 'site': return sortedBy(items, one => [titleOfItem(one), one.item.id]);
    case 'source': return items.sort((one, other) => changedAt(other) - changedAt(one) || compareExactly(other.item.id, one.item.id));
    default: return items.filter(one => showsHidden || one.kind !== 'technique' || !one.item.isHidden);
  }
}

function sortedBy(items: LibraryItem[], words: (item: LibraryItem) => string[]): LibraryItem[] {
  return items.map(item => ({ item, words: words(item) }))
    .sort((one, other) => one.words.reduce((order, word, at) => order || compareNaturally(word, other.words[at]), 0)).map(({ item }) => item);
}

// ── folders and tags ──

/** A folder as it was typed, without empty parts or spaces around the names. */
export function folderName(typed: string): string { return typed.split('/').map(part => part.trim()).filter(Boolean).join('/'); }

/** Every folder in use, and the folders those are in. */
export function foldersOf(library: LibraryDocument): string[] {
  const names = library.prompts.flatMap(prompt => {
    const parts = folderName(prompt.folder).split('/').filter(Boolean);
    return parts.map((_, at) => parts.slice(0, at + 1).join('/'));
  });
  return [...new Set(names)].sort(compareNaturally);
}

/** Tags typed in one line, each once. */
export function tagsIn(typed: string): string[] { return [...new Set(typed.split(',').map(tag => tag.trim()).filter(Boolean))]; }

// ── what a search looks through ──

/** Where it belongs: its folder, its scenario or its address. Searched together with the tags. */
export function placeWords(one: LibraryItem): string {
  switch (one.kind) {
    case 'prompt': return one.item.folder;
    case 'technique': return one.item.needsEncoding ? 'needs encoding' : '';
    case 'source': return [one.item.link, one.item.file ?? ''].join(' ');
    case 'model': return one.item.challenge;
    case 'site': return [one.item.domain, ...one.item.files.map(file => file.path)].join(' ');
  }
}

/** All its other text, except that of a source's file. */
export function otherWords(one: LibraryItem): string {
  switch (one.kind) {
    case 'prompt': return [...one.item.texts.flatMap(text => [text.name, text.text]), ...one.item.followUps, one.item.notes].join('\n');
    case 'technique': return [one.item.about, one.item.when, one.item.example].join('\n');
    case 'source': return one.item.notes;
    case 'model': return [one.item.filters, one.item.tools, one.item.called, one.item.result, one.item.notes].join('\n');
    case 'site': return [...one.item.files.flatMap(file => file.text ?? []), one.item.notes].join('\n');
  }
}

// ── the files of a site ──

/** The paths of a site's files that are not the same any more. */
export function changedFiles(before: LibraryItem | null, after: LibraryItem | null): string[] {
  if (before?.kind !== 'site' || after?.kind !== 'site') return [];
  const fileOf = (site: LibrarySite, path: string) => site.files.find(file => file.path === path);
  return [...new Set([...before.item.files, ...after.item.files].map(file => file.path))].filter(path => {
    const old = fileOf(before.item, path), fresh = fileOf(after.item, path);
    return old?.blob !== fresh?.blob || old?.text !== fresh?.text;
  });
}

/** The site with these files in it, each in the place of one by the same name. */
export function withFiles(site: LibrarySite, files: SiteFile[]): LibrarySite {
  const kept = site.files.map(file => files.find(one => one.path === file.path) ?? file);
  return { ...site, files: [...kept, ...files.filter(file => !site.files.some(one => one.path === file.path))] };
}
