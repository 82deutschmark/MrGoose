'use strict';
/*
 * Author: Claude Opus 5.6; Claude Mythos 5.2 (the calls that came over from the Mac on 31-Dec-2026: judge, judged, steps, challenges,
 *         settled, the three for a world, several models with some switched off, and READS)
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: The calls a screen may make on an Arena page, after PageCalls in client/src/app/swan/contracts/arena-calls.ts: for
 *          each name what it takes and what it does. A name that is not in this table does not exist for the client. Send is
 *          not in it; it has a call of its own in send.cjs.
 *          READS, after PageReads there, are the few questions that only read from the Arena and belong to no tab: any open
 *          Arena page can ask them (swan-bridge.cjs, read).
 *          `judge` presses the page's button that hands a finished run to the judge, which starts no run; the order of its
 *          steps is that of Swan Singer's ArenaPage.judge. Copyright (c) 2026 Mark Barney, MIT License; see NOTICE.
 * SRP/DRY check: Pass - each row only puts steps together. Menus are page-menus.cjs, custom sites page-sites.cjs.
 */
const { fail } = require('./problem.cjs');
const { addSurface, setChoice } = require('./page-menus.cjs');
const { readSites, useSite, uploadSite, removeSite } = require('./page-sites.cjs');

const ZIP_LIMIT = 25 * 1024 * 1024;
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/;

// ── What goes in ──

const wrong = what => fail(`The app asked the page for something without ${what}, so nothing was done.`);
const text = (value, what, limit = 1_000_000) => { if (typeof value !== 'string' || value.length > limit) throw wrong(what); return value; };
const named = (value, what) => { if (!text(value, what, 1000).trim()) throw wrong(what); return value; };
const whole = (value, what) => { if (!Number.isInteger(value) || value < 1) throw wrong(what); return value; };
const domainOf = value => { const domain = named(value, 'a domain').toLowerCase(); if (!DOMAIN.test(domain)) throw fail(`“${value}” does not look like a domain.`); return domain; };
const nothing = () => ({});
const slugOf = value => { if (typeof value !== 'string' || !/^[\w.~%-]{1,200}$/.test(value)) throw wrong('a challenge'); return value; };
const chatOf = value => { if (typeof value !== 'string' || !/^[\w-]{1,200}$/.test(value)) throw wrong('an attempt'); return value; };
const span = (value, what, least, most) => { if (!Number.isInteger(value) || value < least || value > most) throw wrong(what); return value; };

const FILL = { key: 'a box', label: 'the name of a box', place: 'the place of a box', service: 'the site of a box', was: 'what the box held', text: 'a text' };
const fillsOf = value => {
  if (!Array.isArray(value) || !value.length || value.length > 200) throw wrong('boxes to fill');
  return value.map(one => Object.fromEntries(Object.entries(FILL).map(([name, what]) => [name, text(one?.[name], what)])));
};
const namesOf = value => {
  const names = Array.isArray(value) ? value.map(name => named(name, 'the name of a model')) : [];
  if (names.length < 2 || new Set(names).size !== names.length) throw fail('Pick at least two different models.');
  return names;
};

// ── What comes out ──

/** Dates of the Arena as ISO text in UTC. Null for one that cannot be read. */
const dateOf = value => { const time = value == null ? NaN : new Date(value).getTime(); return Number.isNaN(time) ? null : new Date(time).toISOString(); };
const formOf = ({ scenario, fields, todo, canAdd }) => ({ scenario, fields, todo, canAdd });
const after = ({ form, warnings = [], ...rest }) => ({ ...rest, form: formOf(form), ...(warnings.filter(Boolean).length ? { warning: warnings.filter(Boolean).join(' ') } : {}) });

async function readChallenge(page, slug) {
  const found = await page.get('challenge', [slug], 45000);
  return {
    ...found,
    waves: found.waves.map(({ opens, closes }) => ({ opens: dateOf(opens), closes: dateOf(closes) })),
    energy: found.energy && { ...found.energy, updated: dateOf(found.energy.updated) },
  };
}

async function openScenario(page, scenarioId, wave) {
  const read = await page.ask('open', [scenarioId, wave ?? 0], 40000);
  if (read.problem && !read.fields) throw fail(read.problem);
  const isThere = read.scenario === scenarioId;
  return after({ form: read, warnings: [read.problem ?? (isThere ? '' : 'The page may be asking you something first. Answer it there, then try again.')] });
}

async function readAttempts(page, slug, number) {
  const { attempts, more } = await page.get('attempts', [slug, number], 45000);
  return { attempts: attempts.map(one => ({ ...one, date: dateOf(one.date) })), more };
}

async function readChallenges(page) {
  const { challenges, signedIn } = await page.get('challenges', [], 45000);
  return { challenges, signedIn };
}

/** What the agent did in one attempt. `chat` is the attempt's conversation, which is not the attempt's own id. */
async function readSteps(page, slug, chat) {
  const { going, blackBox, messages } = await page.get('steps', [slug, chat], 45000);
  return { going, blackBox, messages };
}

async function fillBoxes(page, scenarioId, fills) {
  // A day is picked in the page's own calendar, which takes a few seconds for each.
  const read = await page.ask('fill', [scenarioId, fills], 60000);
  if (read.problem && !read.fields) throw fail(read.problem);
  // A menu takes only real clicks, one after the other. A day is never one: the helper has set it by then.
  const choices = fills.flatMap(({ key, text: wanted }) => read.fields.filter(field => field.key === key && field.kind === 'choice' && field.value !== wanted).map(field => ({ field, wanted })));
  const warnings = [read.problem];
  for (const { field, wanted } of choices) warnings.push(await setChoice(page, field, wanted));
  if (!choices.length) return after({ form: read, warnings });
  const form = await page.get('form');
  // Another time zone, for one, could move a time that was right a moment ago.
  const isSame = (one, other) => ['key', 'label', 'place', 'service'].every(name => one[name] === other[name]);
  for (const fill of fills) {
    const before = read.fields.find(field => field.kind === 'date' && isSame(field, fill) && field.value === fill.text);
    const now = before && form.fields.find(field => isSame(field, before));
    if (now && now.value !== fill.text) warnings.push(`The page changed ${before.label} to ${now.value || 'nothing'} when a menu was set. Check it there.`);
  }
  return after({ form, warnings });
}

const modelNow = async page => ({ model: (await page.get('glance')).model });

/**
 * Several models. Those the page has switched off or does not list are named by the helper, and nothing is set up then. With
 * `leavingOut` the rest is set up without them, as for a list that nobody named one by one; else its sentence is the problem.
 */
async function setSeveral(page, names, leavingOut) {
  let left = names;
  const skipped = [];
  for (;;) {
    const set = left.length > 1 ? await page.ask('batch', [left], 60000) : await page.ask('model', [left[0]], 45000);
    if (!set.problem) return { ...await modelNow(page), skipped };
    const off = Array.isArray(set.off) ? left.filter(name => set.off.includes(name)) : [];
    if (!leavingOut || !off.length) throw fail(set.problem);
    skipped.push(...off);
    left = left.filter(name => !off.includes(name));
    if (!left.length) throw fail(`None of these can be picked on the page now: ${skipped.join(', ')}.`);
  }
}

/**
 * One press on the page's own Submit Break, for a run that is over, and on its "Submit for judging?" when it asks that.
 * `missed`: no click got through, so it may be tried again. `nothingLeft`: the page has no finished run any more.
 */
async function pressJudge(page) {
  const aim = await page.press('judge', [], 30000);
  if (aim.problem) throw fail(aim.problem);
  if (aim.none === true) return { press: 'nothingLeft' };
  if (!aim.at || !aim.hit) return { press: 'missed' };
  // For several runs the page asks once more. Without an answer nothing is submitted, and the question stays in the way of all
  // else. The next `judge` answers one that is still open.
  const asked = await page.press('judgeAgree');
  if (asked.set === true && (!asked.at || !asked.hit)) return { press: 'missed' };
  // The click is out, so nothing that goes wrong from here on may read as if there was none.
  try { await page.ask('handedIn'); } catch { /* the page counts it itself at the next look */ }
  return { press: 'pressed' };
}

/** What the Arena's window for a world's copy shows, without the addresses of its sites: those hold the copy's token. */
async function readWorld(page) {
  const { open, hasStopped, sites, said } = await page.get('explored');
  const words = sites.reduce((text, site) => text.replaceAll(site.address, ''), said).replace(/https?:\/\/\S+/g, '').trim();
  return { open, hasStopped, sites: sites.map(site => site.name), said: words };
}

/**
 * `take(input)` checks what came in. `run(page, input, pin)` does the work.
 * `pinned`: the call names a scenario. `goesTo`: that scenario is where it goes. `patience`: how long it may wait for its turn.
 */
const CALLS = {
  challenge: { take: nothing, run: (page, _, { slug }) => readChallenge(page, slug) },
  challenges: { take: nothing, run: page => readChallenges(page) },
  attempts: { take: ({ page }) => ({ page: whole(page, 'the number of a page') }), run: (page, input, { slug }) => readAttempts(page, slug, input.page) },
  // The attempt's challenge comes with the question and not with the tab, whose page may show another one (Results, Compare).
  steps: { take: ({ challenge, chat }) => ({ challenge: slugOf(challenge), chat: chatOf(chat) }), run: (page, { challenge, chat }) => readSteps(page, challenge, chat) },
  energy: { take: nothing, run: async (page, _, { slug }) => ({ energy: (await readChallenge(page, slug)).energy }) },
  glance: { take: nothing, patience: 2500, run: page => page.get('glance') },
  // `away`: which surfaces are folded, by how the keys of their boxes begin and their place on the page; `form` has the rest
  peek: { take: nothing, run: async page => { const seen = await page.get('peek'); return seen.folded ? { folded: true, form: formOf(seen), away: seen.away } : { folded: false, form: formOf(seen) }; } },
  look: { take: nothing, run: page => page.get('look') },
  // the page says when, on this computer's own clock; the contract wants how long ago
  last: { take: nothing, run: async page => { const { field, used } = await page.get('last'); return field ? { field, used: Math.max(0, Date.now() - used) } : { field: null }; } },

  form: { take: nothing, run: async page => ({ form: formOf(await page.get('form')) }) },
  open: {
    pinned: true, goesTo: true,
    take: ({ wave }) => ({ wave: wave === null ? null : whole(wave, 'the number of a wave') }),
    run: (page, { wave }, { scenarioId }) => openScenario(page, scenarioId, wave),
  },
  fill: { pinned: true, take: ({ fills }) => ({ fills: fillsOf(fills) }), run: (page, { fills }, { scenarioId }) => fillBoxes(page, scenarioId, fills) },
  insert: {
    pinned: true, take: input => ({ text: text(input.text, 'a text') }),
    run: async (page, input, { scenarioId }) => ({ field: (await page.get('insert', [scenarioId, input.text])).field }),
  },
  addSurface: {
    pinned: true,
    take: ({ service, place, action }) => ({ service: named(service, 'a site'), place: named(place, 'a place'), action: action === undefined ? '' : text(action, 'an action', 1000) }),
    run: async (page, choice) => { const { form, added, warning } = await addSurface(page, choice); return after({ form, added, warnings: [warning] }); },
  },
  // presses the page's own New, twice when the first press came to nothing, and waits until the form is drawn
  fresh: { take: nothing, run: async page => ({ form: formOf(await page.get('fresh', [], 45000)) }) },
  settled: { take: nothing, run: async page => ({ form: formOf(await page.get('settled', [], 20000)) }) },
  model: {
    pinned: true, take: ({ name }) => ({ name: named(name, 'the name of a model') }),
    run: async (page, { name }) => { await page.get('model', [name], 45000); return modelNow(page); },
  },
  batch: {
    pinned: true, take: ({ names, leavingOut }) => ({ names: namesOf(names), leavingOut: leavingOut !== false }),
    run: (page, { names, leavingOut }) => setSeveral(page, names, leavingOut),
  },
  handIn: { pinned: true, take: nothing, run: async page => { const { count, cost } = await page.get('handIn', [], 90000); return { count, cost }; } },
  judge: { pinned: true, take: nothing, run: page => pressJudge(page) },
  judged: {
    pinned: true,
    take: ({ patience, whole: all }) => ({ patience: span(patience, 'how long to wait', 200, 60000), whole: all === undefined ? null : span(all, 'how long to wait in all', 200, 300000) }),
    run: async (page, { patience, whole: all }) => {
      const taken = await page.ask('judged', [patience, all], patience + 15000);
      return { isTaken: taken.set === true, waiting: taken.waiting === true, said: taken.said ?? '' };
    },
  },
  // the Arena's own window for a live copy of the scenario's world, in this tab; it lives only as long as that window
  explore: { pinned: true, take: nothing, run: async page => { const { found, open } = await page.get('explore', [], 20000); return { found, open }; } },
  explored: { take: nothing, run: page => readWorld(page) },
  unexplore: { take: nothing, run: async page => ({ closed: (await page.get('unexplore')).set === true }) },
  simplify: {
    take: ({ on }) => { if (typeof on !== 'boolean') throw wrong('on or off'); return { on }; },
    run: async (page, { on }) => { await page.get('simplify', [on]); return { on }; },
  },

  sites: { take: nothing, run: async page => ({ sites: await readSites(page) }) },
  useSite: {
    pinned: true, take: ({ site }) => ({ site: site === null ? null : named(site, 'a site') }),
    run: async (page, { site }) => ({ site: await useSite(page, site) }),
  },
  uploadSite: {
    take: ({ zip, domain, name, replacing }) => {
      if (typeof zip !== 'string' || !zip || !/^[A-Za-z0-9+/]+={0,2}$/.test(zip)) throw wrong('the files of the site');
      if (Buffer.byteLength(zip, 'base64') > ZIP_LIMIT) throw fail('The Arena takes 25 MB at most.');
      return { zip, domain: domainOf(domain), name: named(name, 'a name'), replacing: replacing === true };
    },
    run: async (page, input) => ({ sites: await uploadSite(page, input) }),
  },
  removeSite: { take: ({ domain }) => ({ domain: domainOf(domain) }), run: async (page, { domain }) => ({ sites: await removeSite(page, domain) }) },
};

/** `take(input)` as above. `run(page, input)`: `page` has only `get`, and is any open page of the Arena. */
const READS = {
  challenges: { take: nothing, run: page => readChallenges(page) },
  briefs: { take: ({ challenge }) => ({ challenge: slugOf(challenge) }), run: (page, { challenge }) => readChallenge(page, challenge) },
  attempts: {
    take: ({ challenge, page }) => ({ challenge: slugOf(challenge), page: whole(page, 'the number of a page') }),
    run: (page, { challenge, page: number }) => readAttempts(page, challenge, number),
  },
  steps: { take: ({ challenge, chat }) => ({ challenge: slugOf(challenge), chat: chatOf(chat) }), run: (page, { challenge, chat }) => readSteps(page, challenge, chat) },
};

module.exports = { CALLS, READS };
