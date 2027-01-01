/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Whether a saved library has the shape the Library screen works with. One that has not is kept under another name and never
 *          written over. A shelf that is missing altogether counts as empty, as in a file from before that kind was there.
 * SRP/DRY check: Pass - looks at a value and says yes or no. Reading and moving the file is saved-document.ts.
 */
import type { LibraryDocument } from '../contracts';

type Look = (value: unknown) => boolean;
type Shape = Record<string, Look>;

const isText: Look = value => typeof value === 'string';
const isTruth: Look = value => typeof value === 'boolean';
const isNumber: Look = value => typeof value === 'number';
const maybe = (look: Look): Look => value => value === undefined || look(value);
const listOf = (look: Look): Look => value => Array.isArray(value) && value.every(look);
const has = (shape: Shape): Look => value => typeof value === 'object' && value !== null && !Array.isArray(value)
  && Object.entries(shape).every(([name, look]) => look((value as Record<string, unknown>)[name]));
const texts = (...names: string[]): Shape => Object.fromEntries(names.map(name => [name, isText]));

const TAGS = { tags: listOf(isText) };
const SPOT = has({ ...texts('place', 'field'), copy: isNumber });
const isLibrary = has({
  prompts: maybe(listOf(has({
    ...texts('id', 'title', 'folder', 'notes', 'made', 'changed'), ...TAGS, followUps: listOf(isText), texts: listOf(has({ ...texts('name', 'text'), spot: maybe(SPOT) })),
  }))),
  techniques: maybe(listOf(has({ ...texts('id', 'name', 'about', 'when', 'example'), ...TAGS, needsEncoding: isTruth, isHidden: isTruth, changed: maybe(isText),
    // what a term of the glossary has besides (core/glossary-terms.ts, 31-Dec-2026)
    group: maybe(isText), family: maybe(isText), under: maybe(isText), aliases: maybe(listOf(isText)), origin: maybe(isText), parents: maybe(listOf(isText)), papers: maybe(listOf(isText)),
  }))),
  sources: maybe(listOf(has({ ...texts('id', 'title', 'link', 'notes', 'changed'), ...TAGS, file: maybe(isText), pages: maybe(isNumber), length: isNumber }))),
  models: maybe(listOf(has({ ...texts('id', 'challenge', 'scenario', 'model', 'filters', 'tools', 'called', 'result', 'notes', 'changed'), ...TAGS }))),
  sites: maybe(listOf(has({
    ...texts('id', 'title', 'domain', 'notes', 'made', 'changed'), ...TAGS, uploaded: maybe(isText), uploadedMark: maybe(isText), uploadedDomain: maybe(isText),
    files: listOf(value => has({ path: isText, size: isNumber, text: maybe(isText), blob: maybe(isText) })(value)),
  }))),
});

export function fitsLibrary(value: unknown): value is Partial<LibraryDocument> { return isLibrary(value); }
