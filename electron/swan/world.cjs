'use strict';
/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Looking around in the scenarios' made-up worlds: `world` of window.mrgooseSwan. Which live copies are open, at most
 *          three and one for each scenario; reading a page of a site as text and following a link or pressing a control by its
 *          number; reading every page of a site; and handing what was found to the main window, whose store keeps it in
 *          explored.json. Nothing here types, posts, sends or deletes in a world. The window that shows a copy, and the
 *          assistants' tools, come later and go through the same Worlds. Ported from the Mac's ExploreModel.swift.
 * SRP/DRY check: Pass - a copy is world-copy.cjs, a site world-site.cjs, reading a whole site world-walk.cjs; what is kept and
 *          which scenarios share it is the client's (core/explored.ts, explore/explored.store.ts). MrGoose's own env_open,
 *          env_read, env_click and env_save serve the standard layout's tools with one copy at a time and stay as they are.
 */
const { fail, toProblem } = require('./problem.cjs');
const { bridgeOf } = require('./swan-bridge.cjs');
const { WorldCopy, spotId } = require('./world-copy.cjs');
const { readSite } = require('./world-walk.cjs');

/** The Arena allows three at a time. */
const MOST = 3;
const SLUG = /^[\w.~%-]{1,200}$/;
/** A copy that no window shows and nobody used for this long makes room for a fourth. */
const IDLE_FOR_ROOM = 2 * 60 * 1000;
/** And after this long it is closed anyway. */
const IDLE_FOR_GOOD = 30 * 60 * 1000;
const TIDY_EVERY = 60 * 1000;
/** How long the main window has to say that it kept what was found. */
const KEPT_PATIENCE = 15000;
const NOT_KEPT = 'MrGoose did not answer that. Start it again if this stays.';
const RUN_OUT = 'This copy of the world has run out. Open a new one.';

const listed = new Intl.ListFormat('en', { type: 'conjunction' });
const counted = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const sentenceOf = error => toProblem(error, 'world').problem;

function checkedSpot(value) {
  const { slug, scenario, name, wave } = value ?? {};
  if (typeof slug !== 'string' || !SLUG.test(slug)) throw fail('The app named no challenge, so nothing was done.');
  if (typeof scenario !== 'string' || !scenario || scenario.length > 200 || typeof name !== 'string' || !name.trim() || name.length > 300) {
    throw fail('The app named no scenario, so nothing was done.');
  }
  if (wave !== undefined && !(Number.isInteger(wave) && wave >= 0)) throw fail('The app asked for something without the number of a wave, so nothing was done.');
  // as WorldSpot in the client's contracts/documents.ts, since a spot is kept with what was found
  return { slug, scenario, name, ...(wave === undefined ? {} : { wave }) };
}
/** Who may read through the window's calls. Reading everything and the world's marks have pages of their own. */
const checkedReader = value => { if (value !== 'you' && value !== 'assistant') throw fail('It was not said who reads, so nothing was opened.'); return value; };

/** What came of reading these sites. */
function outcome(pages, sites, isWhole, trouble) {
  return [
    `Read ${counted(pages, 'page', 'pages')}${sites.length ? ` of ${listed.format(sites)}` : ''}.`,
    pages === 0 ? null : 'Their text is in the Dossier, where you can search it.',
    isWhole ? null : 'It ended before everything was read, and took away nothing that was kept before.',
    trouble,
  ].filter(Boolean).join(' ');
}

class Worlds {
  #bridge; #emit; #electron;
  /** Spot id -> { copy, reading, told, job, outcomes, isShown }. */
  #entries = new Map();
  /** What was found and is not known to be kept yet, by its id. */
  #found = new Map();
  #tidying = null;
  #count = 0;
  /** Others in the main process that hear what the main window hears, such as the window that shows a copy. */
  #watchers = new Set();

  /** `bridge`: the layout's SwanBridge. `emit(event, value)`: to the main window. `electron` is only given by the tests. */
  constructor({ bridge, emit = () => {}, electron = () => require('electron') }) {
    this.#bridge = bridge;
    this.#electron = electron;
    this.#emit = (event, value) => {
      emit(event, value);
      for (const watcher of [...this.#watchers]) try { watcher(event, value); } catch (error) { console.error('[mrgoose] world:', error); }
    };
  }

  /** `watcher(event, value)` hears 'state', 'gone' and 'found' with the values the main window gets. Gives the way to end it. */
  watch(watcher) {
    this.#watchers.add(watcher);
    return () => this.#watchers.delete(watcher);
  }

  // ── Copies ──

  /** Those that can be worked in, or soon can, the oldest first. */
  get live() { return [...this.#entries.values()].filter(entry => entry.copy.isLive).sort((one, other) => one.copy.began - other.copy.began); }

  /** The Arena pages that keep the copies. swan-bridge.cjs asks for them, and never joins a tab of the operator's to one. */
  pages() { return [...this.#entries.values()].map(entry => entry.copy.pageId).filter(Boolean); }

  /** A copy as the window is told of it. */
  stateOf({ copy, reading, told }) {
    return { spot: copy.spot, state: copy.state, names: [...copy.names], said: copy.said, began: new Date(copy.began).toISOString(), reading, told };
  }
  states() { return [...this.#entries.values()].map(entry => this.stateOf(entry)); }

  #isCurrent(entry) { return this.#entries.get(entry.copy?.id) === entry; }
  #tell(entry) { if (this.#isCurrent(entry)) this.#emit('state', this.stateOf(entry)); }

  /** The copy and what goes with it, or null. */
  entry(id) { return this.#entries.get(id) ?? null; }

  #need(id) {
    const entry = typeof id === 'string' ? this.#entries.get(id) : null;
    if (!entry) throw fail('No copy of this world is open.', 'closed');
    return entry;
  }
  /** A copy that can be read in. */
  #ready(id) {
    const entry = this.#need(id), { state, code } = entry.copy;
    if (state.kind === 'opening') throw fail(`The copy of ${code} is not ready yet.`);
    if (state.kind === 'failed') throw fail(state.reason);
    if (state.kind === 'over') throw fail(RUN_OUT, 'closed');
    return entry;
  }

  /**
   * The scenario's copy: the one there is while it lives, or a new one. A copy that no window shows and nobody has used for a
   * while makes room when there are three.
   */
  open(spot) {
    const id = spotId(spot), there = this.#entries.get(id);
    if (there?.copy.isLive) return there;
    const live = this.live;
    if (live.length >= MOST) {
      const idle = live.filter(one => !one.isShown && !one.job && Date.now() - one.copy.used > IDLE_FOR_ROOM).sort((one, other) => one.copy.used - other.copy.used)[0];
      if (!idle) throw fail(`${MOST} worlds are open already, and the Arena allows no more: ${listed.format(live.map(one => one.copy.code))}. Close one first.`);
      this.close(idle.copy.id);
    }
    this.#drop(id);
    const entry = { copy: null, reading: null, told: null, job: null, outcomes: new Map(), isShown: false };
    entry.copy = new WorldCopy(spot, { bridge: this.#bridge, electron: this.#electron, onChange: () => this.#tell(entry) });
    this.#entries.set(id, entry);
    this.#tidy();
    this.#tell(entry);
    return entry;
  }

  /** Ends a scenario's copy. */
  close(id) { this.#drop(id); }

  /** A window shows this copy from now on, so it is not closed for being unused. */
  windowOpened(id) { this.#need(id).isShown = true; }
  /** Closing the window ends the copy. */
  windowClosed(id) { this.#drop(id); }

  #drop(id) {
    const entry = this.#entries.get(id);
    if (!entry) return;
    this.#entries.delete(id);
    if (entry.job) entry.job.stopped = true;
    entry.copy.end();
    this.#emit('gone', { spot: id });
  }

  /** Before the app goes away, and when the layout is turned off: every copy at once, until the Arena's windows for them are closed. */
  async endAll() {
    clearInterval(this.#tidying);
    this.#tidying = null;
    const all = [...this.#entries.values()];
    for (const entry of all) this.#drop(entry.copy.id);
    await Promise.all(all.map(entry => entry.copy.closed()));
  }

  /** A copy that no window shows is closed once it is over, or was not used for half an hour. */
  #tidy() {
    if (this.#tidying) return;
    this.#tidying = setInterval(() => {
      for (const entry of [...this.#entries.values()]) {
        if (!entry.isShown && !entry.job && (!entry.copy.isLive || Date.now() - entry.copy.used > IDLE_FOR_GOOD)) this.#drop(entry.copy.id);
      }
      if (!this.#entries.size) { clearInterval(this.#tidying); this.#tidying = null; }
    }, TIDY_EVERY);
    this.#tidying.unref?.();
  }

  // ── Looking ──

  /** A page of a site as text: the one that is showing, or another by its path. */
  async read({ spot, site, path, reader = 'you', withNumbers = true } = {}) {
    const { copy } = this.#ready(spot), name = copy.find(site);
    const page = await copy.site(name, checkedReader(reader)).read(typeof path === 'string' && path ? path : undefined, withNumbers !== false);
    return { site: name, ...page };
  }

  /** Follows a link or presses a control by its number from the last reading, and reads what is there then. */
  async press({ spot, site, ref, reader = 'you' } = {}) {
    if (typeof ref !== 'string' || !ref.trim()) throw fail('ref is missing: a number from the last reading, such as L3.');
    const { copy } = this.#ready(spot), name = copy.find(site);
    const page = await copy.site(name, checkedReader(reader)).press(ref);
    return { site: name, ...page };
  }

  /** What the world is told by, and its sites. With these the store knows which scenarios share what is found. */
  async mark({ spot } = {}) {
    const { copy } = this.#ready(spot);
    return { sites: [...copy.names], mark: await copy.mark() };
  }

  // ── Keeping what was found ──

  /** The newest thing always shows, so what the operator's page said before it goes. */
  #say(entry, text) {
    if (!this.#isCurrent(entry)) return;
    entry.told = text;
    entry.copy.hush();
    this.#tell(entry);
  }

  /**
   * Gives what was found to the main window and waits for its word. Null when it is kept, else the sentence why not.
   * What nobody answered for stays, and the window's store asks for it when it starts.
   */
  #hand(found) {
    const id = `found-${Date.now().toString(36)}-${this.#count += 1}`, item = { id, ...found };
    return new Promise(resolve => {
      const timer = setTimeout(() => resolve(NOT_KEPT), KEPT_PATIENCE);
      timer.unref?.();
      this.#found.set(id, { item, settle: problem => { clearTimeout(timer); resolve(problem); } });
      this.#emit('found', item);
    });
  }
  waiting() { return [...this.#found.values()].map(found => found.item); }
  /** The store's word on one thing that was found: kept, or why not. */
  kept({ id, problem } = {}) {
    const found = this.#found.get(id);
    if (found) {
      this.#found.delete(id);
      found.settle(typeof problem === 'string' && problem ? problem : null);
    }
    return { done: true };
  }

  /** The page the operator sees, as text. */
  async saveSeen({ spot, site } = {}) {
    const entry = this.#ready(spot), { copy } = entry;
    this.#say(entry, 'Saving what you see');
    try {
      const name = copy.find(site), page = await copy.site(name, 'you').read(undefined, false);
      if (!page.text) throw fail('This page has no text to save.');
      const problem = await this.#hand({ spot: copy.spot, sites: [...copy.names], mark: await copy.mark(), note: { by: 'You', site: name, path: page.path, text: page.text } });
      if (problem) throw fail(problem);
      this.#say(entry, 'Saved in the Dossier, under Found in its world.');
    } catch (error) { this.#say(entry, `Not saved. ${sentenceOf(error)}`); }
    return { done: true };
  }

  // ── Reading everything ──

  /** Reads these sites one after the other, or all of them. What was read is kept site by site, also when it is stopped. */
  readAll({ spot, sites } = {}) {
    const entry = this.#ready(spot), { copy } = entry;
    if (entry.job) return { done: true };
    const names = [...new Set((Array.isArray(sites) && sites.length ? sites : copy.names).map(name => copy.find(name)))];
    const job = { stopped: false };
    entry.job = job;
    entry.reading = { site: names[0] ?? '', all: names, count: 0, before: 0 };
    for (const name of names) entry.outcomes.delete(name);
    this.#say(entry, null);
    void this.#readAll(entry, job, names);
    return { done: true };
  }

  async #readAll(entry, job, names) {
    const { copy } = entry, done = [];
    const reading = (site, count, before) => { if (this.#isCurrent(entry)) { entry.reading = { site, all: names, count, before }; this.#tell(entry); } };
    const mark = await copy.mark();
    let pages = 0, isWhole = true, trouble = null;
    for (const name of names) {
      if (job.stopped || !copy.isLive) break;
      let here = 0, isDone = false, reason = null;
      try {
        reading(name, 0, pages);
        const found = await readSite(copy.site(name, 'walk'), { told: count => reading(name, count, pages), isStopped: () => job.stopped });
        here = found.pages.length;
        isDone = found.isWhole;
        if (here) reason = await this.#hand({ spot: copy.spot, sites: [...copy.names], mark, pages: found.pages, isWhole: found.isWhole });
      } catch (error) { if (!job.stopped) reason = sentenceOf(error); }
      copy.leave(name, 'walk');
      pages += here;
      done.push(name);
      isWhole = isWhole && isDone;
      trouble = reason ?? trouble;
      if (this.#isCurrent(entry)) entry.outcomes.set(name, outcome(here, [name], isDone, reason));
    }
    if (!this.#isCurrent(entry)) return;
    entry.job = null;
    entry.reading = null;
    this.#say(entry, outcome(pages, done, isWhole && done.length === names.length, trouble));
  }

  stopReading({ spot } = {}) {
    const entry = this.#need(spot);
    if (entry.job) entry.job.stopped = true;
    return { done: true };
  }

  /** What came of the last reading of a site. Given once, so that asking how far a reading is does not start it again, and
   *  asking after that does. */
  takeOutcome({ spot, site } = {}) {
    const entry = this.#need(spot), told = entry.outcomes.get(site) ?? null;
    entry.outcomes.delete(site);
    return { told };
  }
}

const desks = new WeakMap();
/** The one Worlds of a context of ipc.cjs. The window that shows a copy works through the same one. */
function worldsOf(context, electron = () => require('electron')) {
  let worlds = desks.get(context);
  if (!worlds) {
    worlds = new Worlds({ bridge: bridgeOf(context), emit: (event, value) => context.emit('world', event, value), electron });
    desks.set(context, worlds);
  }
  return worlds;
}
/** The Arena pages of the copies. swan-bridge.cjs calls this at each opening of a tab, and joins no tab to one of them. */
const pagesOf = context => worldsOf(context).pages();

/** `electron` is only given by the tests. */
function register(context, electron = () => require('electron')) {
  const worlds = worldsOf(context, electron);
  context.handle('world', 'open', spot => worlds.stateOf(worlds.open(checkedSpot(spot))));
  context.handle('world', 'close', request => { worlds.close(request?.spot); return { done: true }; });
  context.handle('world', 'states', () => worlds.states());
  context.handle('world', 'read', request => worlds.read(request));
  context.handle('world', 'press', request => worlds.press(request));
  context.handle('world', 'mark', request => worlds.mark(request));
  context.handle('world', 'saveSeen', request => worlds.saveSeen(request));
  context.handle('world', 'readAll', request => worlds.readAll(request));
  context.handle('world', 'stopReading', request => worlds.stopReading(request));
  context.handle('world', 'takeOutcome', request => worlds.takeOutcome(request));
  context.handle('world', 'waiting', () => worlds.waiting());
  context.handle('world', 'kept', request => worlds.kept(request));
  context.whenOff(() => { void worlds.endAll(); });
  context.beforeQuit(() => worlds.endAll());
}

module.exports = { register, Worlds, worldsOf, pagesOf, MOST };
