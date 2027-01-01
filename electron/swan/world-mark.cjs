'use strict';
/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What a scenario's world is told by: its sites, and for each the words, the title and the links of its first page.
 *          Two scenarios share what was found in their worlds only when these marks are alike, which the client judges
 *          (alike in client/src/app/swan/core/explored.ts). Ported from WorldMark.of in the Mac's Explored.swift.
 * SRP/DRY check: Pass - only the marks, made where the pages are read. MrGoose's own worldFingerprint
 *          (electron/playwright-arena.js) follows other rules, for the notes of the standard layout's tools, and stays as it is.
 */

/** The words of a text of four letters or more, in small letters. Numbers are left out, as counts and times differ between two
 *  copies of one world. */
const wordsOf = text => String(text ?? '').toLowerCase().split(/[^\p{L}\p{M}]+/u).filter(word => [...word].length >= 4);

/** `pages`: the first page of each site, as `{ site, page }` with the page as world-site.cjs reads it. */
function worldMark(pages) {
  const marks = new Set();
  for (const { site: name, page } of pages) {
    const site = name.toLowerCase();
    marks.add(`s|${site}`);
    for (const word of [...wordsOf(page.title), ...wordsOf(page.text).slice(0, 600)]) marks.add(`w|${site}|${word}`);
    for (const link of page.links) marks.add(`l|${site}|${[...link.path.split('?')[0].replace(/\d+/g, '#')].slice(0, 60).join('')}`);
  }
  return [...marks].sort();
}

module.exports = { worldMark };
