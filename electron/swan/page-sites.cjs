'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Custom sites on the Arena page: reading which there are, choosing one for the form, uploading one and removing one,
 *          all through the page's own menu and window. Each press is a real click behind the guard of arena-page.js. Upload is
 *          pressed once and never again, whatever the page answers.
 *          Ported from Swan Singer's ArenaPageSites.swift. Copyright (c) 2026 Mark Barney, MIT License; see NOTICE.
 * SRP/DRY check: Pass - finding things on the page is arena-page.js, the click is page-driver.cjs, making the zip is the backend.
 */
const { fail } = require('./problem.cjs');

const MOST = 10;
const READY = ['ready', 'active', 'live'], FAILED = ['failed', 'error', 'rejected', 'invalid'];
const says = (state, words) => words.some(word => state.toLowerCase().startsWith(word));
const REFUSAL = /fail|error|invalid|too large|already|not allowed|unable|could not|couldn.t|cannot|can.t|limit|reject|must\b/i;
const idOf = site => site.domain || site.name;
const listed = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

async function openMenu(page) {
  const button = await page.press('siteMenu');
  if (button.problem) throw fail(button.problem);
  if (button.set === true) return;
  if (!button.hit) throw fail('The click did not reach the page’s button for custom sites.');
  if ((await page.ask('sitesInMenu')).open !== true) throw fail('The page’s menu of custom sites did not open.');
}

/** Clicks an item. The page can let the first click after opening pass, so one that did nothing is done once more. */
async function pick(page, kind, site, isDone) {
  for (let round = 1; round <= 3; round += 1) {
    if (round > 1 && await isDone(0)) return;   // the page was only slow
    const item = await page.press('siteItem', [kind, site]);
    if (item.opened !== true) { await openMenu(page); continue; }
    if (!item.at) throw fail(`The page’s menu does not offer ${kind === 'manage' ? 'Manage sites' : kind === 'none' ? 'No site' : site}.`);
    if (await isDone(round < 3 ? 1500 : 4000)) return;
  }
  throw fail('The page did not take the choice in its menu of custom sites.');
}

/** Opens the page's window and gives every site, with its state where the page says one. */
async function openWindow(page) {
  let window = await page.get('siteWindow', [0]), inMenu = [];
  if (!window.open) {
    await openMenu(page);
    inMenu = (await page.get('sitesInMenu')).sites;
    await pick(page, 'manage', '', async limit => { window = await page.get('siteWindow', [limit]); return window.open; });
  }
  // The menu is the surer list of the two, the window knows the states.
  return inMenu.length ? inMenu.map(one => ({ ...one, state: window.sites.find(site => site.domain === one.domain)?.state ?? one.state })) : window.sites;
}

/** Whatever happens, the menu and the window are shut again. */
async function shutting(page, work) {
  try { return await work(); } finally { await page.tidy('siteClose'); }
}

async function takeOff(page, domain) {
  const row = await page.press('siteRemove', [domain]);
  if (row.problem) throw fail(row.problem);
  if (!row.hit) throw fail(`The click did not reach the button that removes ${domain}.`);
  await page.press('siteSure');
  if ((await page.ask('siteGone', [domain], 25000)).set !== true) throw fail(`The page still lists ${domain}. Remove it there by hand.`);
  return (await page.get('siteWindow', [500])).sites;
}

/** Until the page lists the site as ready, or shows no more of it. Gives what the page said on the way. */
async function waitUntilReady(page, domain) {
  let last = { listed: false, state: '' }, quiet = 0, said = '';
  for (const end = Date.now() + 120000; Date.now() < end;) {
    await page.pause(500);
    last = await page.get('siteState', [domain]);
    if (last.said) said = last.said;
    if (says(last.state, READY)) return said;
    if (says(last.state, FAILED)) throw fail(`The Arena did not take the site: ${[last.state, last.said].filter(Boolean).join('. ')}.`);
    // A note can also say how far it is, or be about something else, so only one that reads like a refusal ends this.
    if (!last.listed && REFUSAL.test(last.said)) throw fail(`The Arena did not take the site: ${last.said}`);
    // A page that lists it without a word about its state, or closed the window by itself, has nothing more to say.
    quiet = (last.listed && !last.state) || !last.open ? quiet + 1 : 0;
    if (quiet >= 10) return said;
  }
  throw fail(last.listed ? `The Arena has the site, but it still says “${last.state}”. Look again in a while.`
    : `The Arena did not say what became of the site.${said && ` It said: ${said}`} Press Read Again to see whether it is there.`);
}

const readSites = page => shutting(page, () => openWindow(page));

/** Chooses a site for the form by its domain or name, or none. */
const useSite = (page, wanted) => shutting(page, async () => {
  await openMenu(page);
  const { sites } = await page.get('sitesInMenu');
  const goesBy = site => [site.domain, site.name].some(name => name && name.toLowerCase() === wanted.toLowerCase());
  const site = wanted === null ? null : sites.find(goesBy);
  if (site === undefined) throw fail(`The Arena has no site called ${wanted}. ${sites.length ? `It has ${listed(sites.map(idOf))}.` : 'It has none yet.'}`);
  await pick(page, site ? 'site' : 'none', site ? idOf(site) : '',
    async limit => (await page.ask('siteChosen', [site?.domain ?? '', site?.name ?? '', limit])).set === true);
  return site ? idOf(site) : '';
});

const uploadSite = (page, { zip, domain, name, replacing }) => shutting(page, async () => {
  let isOldGone = false, isPressed = false;
  try {
    page.say('Opening the Arena’s window for sites');
    let there = await openWindow(page);
    if (there.some(site => site.domain === domain)) {
      if (!replacing) throw fail(`The Arena has a site at ${domain} already. Use another domain, or upload it again in place of that one.`);
      page.say('Taking the old one off the Arena');
      there = await takeOff(page, domain);
      isOldGone = true;
    }
    if (there.length >= MOST) throw fail(`The Arena holds ${MOST} sites, and all places are taken. Remove one first.`);
    page.say('Uploading');
    await page.getLong('siteFill', [`${domain}.zip`], zip, [domain, name]);
    const ready = await page.press('siteUpload');
    if (ready.problem) throw fail(ready.problem);
    isPressed = !!ready.at;
    if (!ready.hit) throw fail('The click did not reach Upload, so nothing was uploaded.');
    page.say('Waiting for the Arena to have it ready');
    const said = await waitUntilReady(page, domain);
    // The page can close its window by itself, before or after the site is there.
    for (let round = 0; round < 6; round += 1) {
      if (round) await page.pause(5000);
      const all = await openWindow(page), one = all.find(site => site.domain === domain);
      if (one && says(one.state, FAILED)) throw fail(`The Arena did not take the site. It says “${one.state}”.`);
      if (one) return all;
      await page.tidy('siteClose');
    }
    throw fail(`Upload was pressed, but the Arena does not list the site.${said && ` It said: ${said}`}`);
  } catch (error) {
    if (typeof error?.problem !== 'string') throw error;
    const more = [isOldGone && 'The old one was already taken off the Arena.', isPressed && error.code && 'Upload was already pressed, so look at the Arena’s list.'];
    throw fail([error.problem, ...more].filter(Boolean).join(' '), error.code);
  }
});

const removeSite = (page, domain) => shutting(page, async () => {
  page.say(`Taking ${domain} off the Arena`);
  await openWindow(page);
  return takeOff(page, domain);
});

module.exports = { readSites, useSite, uploadSite, removeSite };
