/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: A text without capitals, accents and wide letters, which is how the glossary, the technique outline and the workbench
 *          compare names: a term asked for by name, a proposed name that a model writes a little differently each time. Ported
 *          from LibraryIndex.plain and WorkbenchStore.plain.
 * SRP/DRY check: Pass with a note - library/library-index.ts has the same fold as `plain`, and the Library's search uses that one.
 *          The rules of core/ cannot import it from there: library/items.ts will read the glossary from core/, and the two would
 *          then import each other. Once library-index.ts takes its `plain` from here, there is one copy again.
 */

/** Without capitals, accents and wide letters. Letters that can be written in two ways, such as Korean ones, come out the same way. */
export function plainText(text: string): string {
  return text.replace(/[\uFF00-\uFFEF\u3000]+/g, wide => wide.normalize('NFKC')).normalize('NFD').replace(/\p{M}+/gu, '').normalize('NFC').toLowerCase();
}

/** The same with single spaces and none at the ends, so that a model's small variations of a name are one name. */
export function plainWords(text: string): string { return plainText(text).split(/\s+/).filter(Boolean).join(' '); }
