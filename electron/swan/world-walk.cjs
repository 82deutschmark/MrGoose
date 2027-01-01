'use strict';
/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Reads a whole site of a made-up world: from its first page along every link and every place in its side bars, up to a
 *          number of pages, each once. Gives the pages as text, and says whether it came to its end. It goes only where
 *          world-page.js gives a number, so it never types, posts, sends or deletes. Ported from the Mac's WorldWalk.swift.
 * SRP/DRY check: Pass - reading one page is world-site.cjs; keeping what was read is the client's explore/explored.store.ts.
 */

const MOST = 40;
/** The same place with other questions behind it, such as another order, comes a few times and no more. */
const MOST_OF_A_KIND = 4;
/** One page that does not open is no reason to stop. This many in a row are. */
const MOST_MISSES = 6;

/**
 * `site`: a WorldSite. `told(count)` hears after each page how many there are. `isStopped()` true, or a copy that runs out,
 * gives what was read so far, and `isWhole` is false. Answers `{ pages: [{ site, path, title, text }], isWhole }`.
 */
async function readSite(site, { most = MOST, told = () => {}, isStopped = () => false } = {}) {
  // What leads on: an address, or something to press on a page that has no address of its own, such as a channel.
  const pages = [], ways = [], seen = new Set(), texts = new Set(), kinds = new Map();
  let misses = 0, isCut = false;

  const take = (page, name) => {
    seen.add(`go ${page.path}`);
    // Two ways to one page, or a list in another order.
    if (!page.text || texts.has(page.text)) return;
    texts.add(page.text);
    pages.push({ site: site.name, path: name, title: page.title, text: page.text });
    told(pages.length);
    for (const link of page.links) {
      if (seen.has(`go ${link.path}`)) continue;
      seen.add(`go ${link.path}`);
      const place = link.path.split('?')[0], count = (kinds.get(place) ?? 0) + 1;
      kinds.set(place, count);
      if (count <= MOST_OF_A_KIND) ways.push({ go: link.path });
    }
    // Known by its words alone, because a side bar is on every page.
    for (const control of page.controls) {
      if (!control.isPlace || seen.has(`press ${control.label}`)) continue;
      seen.add(`press ${control.label}`);
      ways.push({ press: control.label, on: page.path });
    }
  };

  const first = await site.read(undefined, false);
  take(first, first.path);
  while (pages.length < most && ways.length && !isStopped() && misses < MOST_MISSES) {
    const step = ways.shift();
    try {
      if (step.go !== undefined) take(await site.read(step.go, false), step.go);
      else {
        const there = await site.read(site.path === step.on ? undefined : step.on, false);
        const control = there.controls.find(one => one.label === step.press);
        if (!control) continue;
        const page = await site.press(control.ref);
        const hasAddress = page.path !== there.path;
        // Read again without numbers, as the same text with them would pass for another page.
        take(await site.read(undefined, false), hasAddress ? page.path : `${there.path} › ${step.press}`);
      }
      misses = 0;
    } catch {
      if (site.isOver || isStopped()) { isCut = true; break; }
      misses += 1;
    }
  }
  return { pages, isWhole: !isCut && misses < MOST_MISSES && (!ways.length || pages.length >= most) };
}

module.exports = { readSite, MOST };
