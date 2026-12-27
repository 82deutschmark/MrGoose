'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The calls a screen may make on an Arena page, after PageCalls in client/src/app/swan/contracts/arena-calls.ts: for
 *          each name what it takes and what it does. A name that is not in this table does not exist for the client. Send is
 *          not in it; it has a call of its own in send.cjs.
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

async function fillBoxes(page, scenarioId, fills) {
  const read = await page.ask('fill', [scenarioId, fills], 30000);
  if (read.problem && !read.fields) throw fail(read.problem);
  // A menu takes only real clicks, one after the other.
  const choices = fills.flatMap(({ key, text: wanted }) => read.fields.filter(field => field.key === key && field.kind === 'choice' && field.value !== wanted).map(field => ({ field, wanted })));
  const warnings = [read.problem];
  for (const { field, wanted } of choices) warnings.push(await setChoice(page, field, wanted));
  return after({ form: choices.length ? await page.get('form') : read, warnings });
}

const modelNow = async page => ({ model: (await page.get('glance')).model });

/**
 * `take(input)` checks what came in. `run(page, input, pin)` does the work.
 * `pinned`: the call names a scenario. `goesTo`: that scenario is where it goes. `patience`: how long it may wait for its turn.
 */
const CALLS = {
  challenge: { take: nothing, run: (page, _, { slug }) => readChallenge(page, slug) },
  attempts: {
    take: ({ page }) => ({ page: whole(page, 'the number of a page') }),
    run: async (page, input, { slug }) => {
      const { attempts, more } = await page.get('attempts', [slug, input.page], 45000);
      return { attempts: attempts.map(one => ({ ...one, date: dateOf(one.date) })), more };
    },
  },
  energy: { take: nothing, run: async (page, _, { slug }) => ({ energy: (await readChallenge(page, slug)).energy }) },
  glance: { take: nothing, patience: 2500, run: page => page.get('glance') },
  peek: { take: nothing, run: async page => { const seen = await page.get('peek'); return seen.folded ? { folded: true } : { folded: false, form: formOf(seen) }; } },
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
  fresh: { take: nothing, run: async page => ({ form: formOf(await page.get('fresh')) }) },
  model: {
    pinned: true, take: ({ name }) => ({ name: named(name, 'the name of a model') }),
    run: async (page, { name }) => { await page.get('model', [name], 30000); return modelNow(page); },
  },
  batch: {
    pinned: true, take: ({ names }) => ({ names: namesOf(names) }),
    run: async (page, { names }) => { const { skipped = [] } = await page.get('batch', [names], 45000); return { ...await modelNow(page), skipped }; },
  },
  handIn: { pinned: true, take: nothing, run: async page => { const { count, cost } = await page.get('handIn', [], 90000); return { count, cost }; } },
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

module.exports = { CALLS };
