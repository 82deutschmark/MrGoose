/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Finds things in the library: every word has to be there, in any order, whatever the capitals and accents. The best come
 *          first: a word in the title counts most, then tags, folder and address, then the text. It holds its own copy of every text
 *          without capitals and accents, so a shelf of long papers is searched while one types. Ported from LibraryIndex.swift.
 * SRP/DRY check: Pass - `plain` is also what the list of past attempts searches with. plainName in core/ is for names and drops spaces.
 */
import type { LibraryItem } from '../contracts';
import { compareExactly } from '../core/characters';
import { changedAt, otherWords, placeWords, titleOfItem } from './items';

interface Page { title: string; place: string; words: string; /** the text of a source's file, kept when only the item changes */ file: string; changed: number; }

/** Without capitals, accents and wide letters. Letters that can be written in two ways, such as Korean ones, come out the same way. */
export function plain(text: string): string {
  return text.replace(/[\uFF00-\uFFEF\u3000]+/g, wide => wide.normalize('NFKC')).normalize('NFD').replace(/\p{M}+/gu, '').normalize('NFC').toLowerCase();
}

export const wordsOf = (query: string): string[] => query.split(/\s+/).map(plain).filter(Boolean);

export class LibraryIndex {
  private readonly pages = new Map<string, Page>();

  /** Tags and the rest are joined so that no word can match across two of them. */
  put(item: LibraryItem): void {
    const { id, tags } = item.item;
    this.pages.set(id, {
      title: plain(titleOfItem(item)), place: plain([placeWords(item), ...tags].join('\n')), words: plain(otherWords(item)),
      file: this.pages.get(id)?.file ?? '', changed: changedAt(item),
    });
  }
  putFile(text: string, id: string): void { const page = this.pages.get(id); if (page) page.file = plain(text); }
  remove(id: string): void { this.pages.delete(id); }

  /** The ids of what matches, best first. Nothing for a search without words. */
  search(query: string): string[] {
    const whole = plain(query.trim()), words = wordsOf(query);
    if (!words.length) return [];
    const found: { id: string; points: number; changed: number }[] = [];
    for (const [id, page] of this.pages) {
      const each = words.map(word => pointsFor(word, page));
      if (each.includes(0)) continue;
      const start = page.title === whole ? 100 : page.title.startsWith(whole) ? 30 : 0;
      found.push({ id, points: each.reduce((sum, points) => sum + points, start), changed: page.changed });
    }
    // Newer first among equals, and then by id, so the order never changes by itself.
    return found.sort((one, other) => other.points - one.points || other.changed - one.changed || compareExactly(one.id, other.id)).map(one => one.id);
  }
}

/** 0 when the word is nowhere. */
function pointsFor(word: string, page: Page): number {
  const at = page.title.indexOf(word);
  if (at !== -1) return at === 0 || page.title[at - 1] === ' ' ? 12 : 8;
  return page.place.includes(word) ? 5 : page.words.includes(word) ? 2 : page.file.includes(word) ? 1 : 0;
}
