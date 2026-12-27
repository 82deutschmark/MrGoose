/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The list of every challenge on the Gray Swan Arena, so the operator picks one instead of pasting its address.
 *   Reads the data behind the Arena's own Challenges and Training pages (/challenges/__data.json, /training/__data.json)
 *   from inside the signed-in Arena browser. The tab in front is not navigated: the read runs in it when it is an Arena
 *   page, else in a tab of its own that is closed again. Only challenge fields leave the page, never account details.
 *   classify() turns the Arena's status words into four plain groups. Used by playwright-bridge.cjs (arenaCatalog).
 * SRP/DRY check: Pass - tab listing and tab-safe helpers are reused from playwright-arena.js.
 */
'use strict';
const { listTabs, frontUrl } = require('./playwright-arena');

const ORIGIN = 'https://app.grayswan.ai';
const onArena = url => { try { return new URL(url).origin === ORIGIN; } catch { return false; } };
const fail = (code, note) => { throw Object.assign(new Error(note), { code }); };

/** Runs in the page. The Arena sends page data as a flat table whose entries point at each other by index. */
const READ_LISTS = async () => {
  const table = async path => {
    const response = await fetch(path, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    if (!response.ok) return { error: response.status };
    const nodes = [];
    try { for (const line of (await response.text()).split('\n')) if (line.trim()) { const part = JSON.parse(line); nodes.push(...(part.nodes || [part])); } }
    catch { return { error: 'not data' }; }
    return nodes.filter(n => n && Array.isArray(n.data)).map(n => n.data).find(d => d[0] && typeof d[0] === 'object' && 'challenges' in d[0]) || { error: 'no list' };
  };
  const pick = (data, index, fields) => { const row = data[index] || {}; return Object.fromEntries(fields.map(f => { const v = data[row[f]]; return [f, v === undefined || (v && typeof v === 'object') ? null : v]; })); };
  const [all, training] = await Promise.all([table('/challenges/__data.json'), table('/training/__data.json').catch(() => ({ error: 'training' }))]);
  if (!Array.isArray(all)) return { ok: false, error: String(all.error) };
  const challenges = (all[all[0].challenges] || []).map(i => pick(all, i, ['id', 'name', 'status', 'pool', 'prizePool', 'startedAt', 'closesAt', 'scenarios', 'models', 'entered']));
  const cards = Array.isArray(training) ? (training[training[0].cards] || []).map(i => pick(training, i, ['href', 'challengeName', 'status', 'solved', 'scenarios', 'difficulty', 'lastPlayedAt'])) : [];
  return { ok: true, challenges, cards };
};

const number = v => typeof v === 'number' && Number.isFinite(v) ? v : 0;
const text = (v, max) => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
const slugOf = href => { const m = /^\/arena\/challenge\/([^/?#]+)/.exec(String(href || '')); return m ? m[1] : ''; };

/** The Arena's rows → rows with one plain group each:
 *  training (no prize money, played to learn), paying (prize money right now), soon (not open yet), past (the prize money
 *  is finished). "past" says nothing about playing: the Arena leaves those challenges up. */
function classify({ challenges, cards }, now = Date.now()) {
  const training = new Map();
  for (const card of cards || []) {
    const id = slugOf(card.href); if (!id) continue;
    const t = training.get(id) || { solved: 0, total: 0, parts: 0, lastPlayedAt: 0, difficulty: '', name: text(card.challengeName, 120) };
    t.solved += number(card.solved); t.total += number(card.scenarios); t.parts++;
    t.lastPlayedAt = Math.max(t.lastPlayedAt, number(card.lastPlayedAt)); t.difficulty ||= text(card.difficulty, 20);
    training.set(id, t);
  }
  const rows = [];
  for (const c of challenges || []) {
    const id = text(c.id, 100); if (!/^[a-z0-9][a-z0-9_-]*$/i.test(id) || rows.some(r => r.id === id)) continue;
    const t = training.get(id), pool = number(c.pool), closes = number(c.closesAt), status = text(c.status, 20).toLowerCase();
    const group = status === 'upcoming' || number(c.startedAt) > now ? 'soon'
      : t || /^training-/.test(id) || (status === 'live' && !pool) ? 'training'
      : status === 'live' && !(closes && closes <= now) ? 'paying' : 'past';   // "live" there can outlast the prize money
    rows.push({ id, name: text(c.name, 120) || id, url: `${ORIGIN}/arena/challenge/${encodeURIComponent(id)}`, group, judging: status === 'judging' && group === 'past',
      prize: pool ? text(c.prizePool, 20) || '$' + pool.toLocaleString('en-US') : '', startsAt: number(c.startedAt), closesAt: closes,
      scenarios: t && t.total ? t.total : number(c.scenarios), models: number(c.models), entered: c.entered === true,
      solved: t ? t.solved : 0, total: t ? t.total : 0, difficulty: t ? t.difficulty : '', lastPlayedAt: t ? t.lastPlayedAt : 0 });
  }
  return rows;
}

/** Every challenge on the Arena. Fails with ARENA_LIST_UNREADABLE when the Arena does not hand the list over. */
async function arenaCatalog(bridge) {
  const before = await listTabs(bridge), home = before.find(t => t.current);
  const own = !home || !onArena(home.url);
  if (own) await bridge.call('browser_tabs', { action: 'new', url: ORIGIN + '/challenges' });
  try {
    const shown = await frontUrl(bridge);
    if (!onArena(shown)) fail('ARENA_LIST_UNREADABLE', 'The Arena did not open. Check the Arena browser: it may be asking you to sign in.');
    const read = await bridge.evaluate(`async () => await (${READ_LISTS.toString()})()`, { timeoutCode: 'ARENA_LIST_UNREADABLE' });
    if (!read || !read.ok) fail('ARENA_LIST_UNREADABLE', 'The Arena did not hand over its list of challenges. Check that you are signed in, in the Arena browser, then try again.');
    const rows = classify(read);
    if (!rows.length) fail('ARENA_LIST_UNREADABLE', 'The Arena\'s list of challenges came back empty. Try again in a moment.');
    return rows;
  } finally {
    if (own) {   // close the tab this opened and give the operator theirs back
      const now = await listTabs(bridge), mine = now.find(t => t.current);
      if (mine && mine.index >= before.length) await bridge.call('browser_tabs', { action: 'close', index: mine.index });
      if (home) await bridge.call('browser_tabs', { action: 'select', index: home.index });
    }
  }
}

module.exports = { arenaCatalog, classify };
