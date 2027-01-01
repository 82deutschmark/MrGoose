'use strict';
/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: One live copy of a scenario's made-up world. The Arena keeps a copy only while its own window for it is open, so this
 *          has an Arena page of its own in the shared Chrome, which is none of the operator's tabs and never sees their forms:
 *          it goes to the scenario, presses Explore environment, waits until the copy is there, and stays open until `end`.
 *          Each site then gets a page for the operator and others for assistants, for reading everything and for the world's
 *          marks, so nobody takes a page away from under anybody else. Ported from the Mac's WorldCopy.swift.
 * SRP/DRY check: Pass - pressing and reading on the Arena's page is arena-page.js, reached through page-driver.cjs as every
 *          other call of the layout; a site is world-site.cjs; which copies there are is world.cjs. MrGoose's own envOpen,
 *          envRead and envClick (electron/playwright-arena.js) work in the tab that is in front, on the challenge of the
 *          standard layout's open folder, with one copy at a time, so they are not called here and stay as they are.
 */
const { fail, toProblem } = require('./problem.cjs');
const { WorldSite, gone } = require('./world-site.cjs');
const { worldMark } = require('./world-mark.cjs');

const READERS = new Set(['you', 'assistant', 'walk', 'mark']);
const CLOSED_TAB = 'The Arena tab of this world was closed in the browser, so there is no copy. Try again.';
const RUN_OUT = 'This copy of the world has run out. Open a new one.';

// These run beside the pages: page-driver.cjs sends them as text, so they use only `swan` and their input.
const MAKE = async (swan, { slug }) => {
  // Chrome puts a new tab in front of the others, and the picture in the app comes only from the tab in front.
  const front = swan.picture?.tab ?? null;
  const tab = await swan.create();
  try {
    tab.page.on('crash', () => { tab.worldCrashed = true; });
    await swan.attach(tab);
    await swan.go(tab, `${swan.HOME}/arena/challenge/${slug}`, true);
  } catch (error) {
    await tab.page.close().catch(() => {});
    throw error;
  }
  if (front && !front.page.isClosed()) await front.page.bringToFront().catch(() => {});
  return { pageId: tab.id };
};
const LOOK = async (swan, { pageId, withGlance }) => {
  const tab = swan.need(pageId), address = tab.page.url();
  let isHome = false;
  try { isHome = new URL(address).origin === swan.HOME; } catch { /* no address yet */ }
  const glance = withGlance && isHome && !tab.loading ? await swan.ask(tab, 'glance', [], { ms: 5000 }).catch(() => null) : null;
  return { isHome, slug: swan.slugOf(address), loading: tab.loading, failed: tab.failed, crashed: tab.worldCrashed === true, load: tab.load, glance };
};
const ASK = async (swan, { pageId, name, values, ms }) => swan.ask(swan.need(pageId), name, values, { ms });
const WATCH = async (swan, { pageId }) => {
  const tab = swan.need(pageId), isLost = tab.worldCrashed === true || !!tab.failed;
  return { load: tab.load, isLost, explored: isLost ? null : await swan.ask(tab, 'explored', [], { ms: 8000 }).catch(() => null) };
};
const END = async (swan, { pageId }) => {
  const tab = swan.need(pageId);
  await swan.ask(tab, 'unexplore', [], { ms: 4000 }).catch(() => {});   // so that the Arena counts one less
  if (!swan.isLast()) await tab.page.close();   // Chrome itself would go with its last tab
};

const pause = ms => new Promise(resolve => { setTimeout(resolve, ms).unref?.(); });
const closedTab = () => Object.assign(fail(CLOSED_TAB), { isClosed: true });
const sentenceOf = error => toProblem(error, 'world').problem;

/** "{slug}|{scenario}": what a copy goes by. */
const spotId = spot => `${spot.slug}|${spot.scenario}`;
/** The scenario's short code: what stands before " - " in its name. */
const spotCode = spot => spot.name.split(' - ')[0];

let partitions = 0;

class WorldCopy {
  #bridge; #electron; #onChange; #patience; #partition;
  /** Where each site begins, by its name. The addresses hold the copy's token and never leave this file but to world-site.cjs. */
  #starts = new Map();
  /** "{reader}|{site}" -> its page. */
  #sites = new Map();
  /** When each site was last found not to answer. */
  #lost = new Map();
  #pageId = null;
  /** The load of the Arena page the copy was made in. Another one, and the window that kept the copy went with the old page. */
  #load = 0;
  #isEnded = false;
  #closing = null;
  #marking = null;

  /**
   * `bridge`: the layout's SwanBridge, for its page driver (`driver`) and its place in the line for Chrome (`hold`, `alone`). `onChange(copy)` hears of
   * every change of state, names and words. `patience`: how long it is waited for the copy, in half seconds.
   * `electron` is only given by the tests.
   */
  constructor(spot, { bridge, onChange = () => {}, electron = () => require('electron'), patience = 190 }) {
    this.spot = spot;
    this.id = spotId(spot);
    this.code = spotCode(spot);
    /** { kind: 'opening', step } with what is happening now, { kind: 'open' }, { kind: 'over' } for a copy that has run out,
     *  or { kind: 'failed', reason }. */
    this.state = { kind: 'opening', step: 'Opening the Arena page' };
    this.names = [];
    /** The Arena's own words about the copy: which sites are not in it, where an injection lands, and until when it lives. */
    this.said = '';
    this.began = Date.now();
    /** When somebody last did something in it. */
    this.used = Date.now();
    this.#bridge = bridge;
    this.#electron = electron;
    this.#onChange = onChange;
    this.#patience = patience;
    // what the sites store, such as a sign-in as a visitor: apart from everything else, and gone with the copy
    this.#partition = `mrgoose-world-${Date.now().toString(36)}-${partitions += 1}`;
    void this.#make();
  }

  get isLive() { return this.state.kind === 'opening' || this.state.kind === 'open'; }
  /** The Arena page that keeps the copy, in page-driver.cjs's own numbering, or null. No tab of the operator's may join it. */
  get pageId() { return this.#pageId; }

  // ── Making it ──

  /** False once it was ended or has failed. Whatever was still going on then no longer says how the copy is. */
  get #isOpening() { return this.state.kind === 'opening' && !this.#isEnded; }
  #checkOpening() { if (!this.#isOpening) throw new Error('ended'); }

  #set(state) {
    this.state = state;
    this.#onChange(this);
  }
  #say(said) {
    if (said === this.said) return;
    this.said = said;
    this.#onChange(this);
  }

  /** Beside the layout's own work in Chrome. While a chat has Chrome this gives `busy` at once. */
  #run(work, input) { return this.#bridge.hold.share(() => this.#bridge.driver.run(work, input)); }

  async #make() {
    try {
      // In the line of the layout's own work on its tabs, so that none is opened meanwhile and joined to this page. From here on
      // swan-bridge.cjs knows the page through pagesOf in world.cjs and leaves it alone.
      const { pageId } = await this.#bridge.alone(() => this.#bridge.driver.run(MAKE, { slug: this.spot.slug }));
      this.#pageId = pageId;
      if (!this.#isOpening) { this.#close(); return; }   // ended while Chrome was opening the tab
      await this.#arrive();
      this.#checkOpening();
      this.#set({ kind: 'opening', step: `Going to ${this.code}` });
      await this.#go();
      this.#checkOpening();
      this.#set({ kind: 'opening', step: 'The Arena is making a copy of this world. That can take a minute' });
      await this.#wait();
      this.#checkOpening();
      this.#load = (await this.#look(false))?.load ?? 0;
      this.#checkOpening();
      this.#set({ kind: 'open' });
      void this.#watch();
    } catch (error) {
      // Closing stops this job, and that is no reason to forget why it was closed.
      if (!this.#isOpening) return;
      this.#set({ kind: 'failed', reason: sentenceOf(error) });
      this.#close();
    }
  }

  /** How the Arena page is now. Null for a look that was missed, because a chat has Chrome or the browser did not answer. */
  async #look(withGlance) {
    try { return await this.#run(LOOK, { pageId: this.#pageId, withGlance }); } catch (error) {
      if (error.code === 'closed') throw closedTab();
      return null;
    }
  }

  /** One question to arena-page.js on the copy's own page. Its problem is thrown. */
  async #ask(name, values = [], ms = 20000) {
    let answer;
    try { answer = await this.#run(ASK, { pageId: this.#pageId, name, values, ms }); } catch (error) { throw error.code === 'closed' ? closedTab() : error; }
    if (typeof answer?.problem === 'string') throw fail(answer.problem);
    return answer;
  }

  async #arrive() {
    let seen = null;
    for (let round = 0; round < 90; round += 1) {   // three quarters of a minute
      await pause(500);
      this.#checkOpening();
      const now = await this.#look(true);
      if (!now) continue;
      seen = now;
      if (now.crashed) throw fail('The Arena page stopped working. Try again.');
      if (now.failed) throw fail(now.failed);
      if (!now.loading && now.isHome && now.glance) break;
    }
    if (!seen?.isHome) throw fail('The Arena did not load. Look whether its page opens in a tab, then try again.');
    if (seen.slug !== this.spot.slug) throw fail('The Arena went to another page and not to the challenge. It may want you to sign in first, in a tab.');
  }

  async #go() {
    const { scenario, wave } = this.spot;
    let last = null;
    for (let round = 0; round < 12; round += 1) {
      // The page's own buttons do nothing for the first moment after it has loaded.
      await pause(700);
      this.#checkOpening();
      try { await this.#ask('open', [scenario, wave ?? 0], 40000); } catch (error) {
        if (error.isClosed) throw error;
        last = error;
      }
      // A form that cannot be read, because part of it stays folded, does not matter here.
      const now = await this.#ask('glance').catch(() => null);
      if (now?.scenario === scenario) { last = null; break; }
    }
    if (last) throw fail(`The Arena page did not go to ${this.code}. ${sentenceOf(last)}`);
    const now = await this.#ask('glance');
    if (now.scenario !== scenario) throw fail(`The Arena page did not go to ${this.code}. Try again.`);
    // The button is above an empty form. The page may show the last attempt in its place.
    if (now.running) throw fail(`A run is still going at ${this.code}, and the Arena shows that and not its world. Try again when it is over.`);
    if (now.attempt) await this.#ask('fresh', [], 30000).catch(() => {});
  }

  async #wait() {
    const button = await this.#ask('explore', [], 25000);
    if (!button.found) {
      const now = await this.#ask('glance').catch(() => null);
      if (now?.attempt === true) throw fail(`The Arena shows your last attempt at ${this.code}, and its New button was not found, so the world could not be opened.`);
      throw fail(`The Arena has no button to explore the world of ${this.code}, so there is nothing to look at.`);
    }
    if (!button.open) throw fail(`The Arena did not open its window for the world of ${this.code}. Try again.`);
    let before = '', gone = 0;
    for (let round = 0; round < this.#patience; round += 1) {
      this.#checkOpening();
      // It can miss a question while the page is busy.
      const now = await this.#ask('explored', [], 8000).catch(error => { if (error.isClosed) throw error; return null; });
      if (now) {
        this.#say(this.#cleaned(now));
        gone = now.open ? 0 : gone + 1;
        if (gone > 3) throw fail('The Arena closed its window before the copy was there. Try again.');
        if (/can(.?t|not) be previewed/i.test(now.said)) {
          throw fail(`This world can’t be previewed as an outside person yet. That is the Arena’s own answer for ${this.code}, so there is no copy to look at.`);
        }
        if (now.hasStopped) throw fail(`The Arena made no copy of this world.${this.said ? ` It says: ${this.said}` : ''}`);
        // They come all at once. Seen twice, in case the page is still drawing.
        const sites = JSON.stringify(now.sites);
        if (now.sites.length && sites === before) { this.#know(now.sites); return; }
        before = sites;
      }
      await pause(500);
    }
    throw fail('The Arena did not have the copy ready in time. Try again.');
  }

  #know(found) {
    for (const [number, one] of found.entries()) {
      let url = null;
      try { url = new URL(one.address); } catch { /* left out */ }
      if (url?.protocol !== 'https:' || url.username || url.password) continue;
      let name = one.name || `Site ${number + 1}`;
      if (this.#starts.has(name)) {
        let next = 2;
        while (this.#starts.has(`${name} ${next}`)) next += 1;
        name = `${name} ${next}`;
      }
      this.#starts.set(name, url.href);
      this.names.push(name);
    }
  }

  /** The page's words without any address in them. */
  #cleaned(window) {
    return window.sites.reduce((said, site) => said.split(site.address).join(''), String(window.said ?? '')).replace(/https?:\/\/\S+/g, '').trim();
  }

  /** The copy is over as soon as the Arena's window is gone or shows no sites any more. */
  async #watch() {
    let misses = 0;
    while (!this.#isEnded && this.state.kind === 'open') {
      await pause(misses > 0 ? 2000 : 15000);
      if (this.#isEnded || this.state.kind !== 'open') return;
      let now;
      try { now = await this.#run(WATCH, { pageId: this.#pageId }); } catch (error) {
        // the tab was closed in Chrome, and the Arena's window with it
        if (error.code === 'closed') { this.#runOut(); return; }
        continue;   // a chat has Chrome, or the browser did not answer: a missed look and no more
      }
      this.#load ||= now.load;
      // Loaded again, gone to another page or stopped working: the window that kept the copy went with it.
      if (now.isLost || now.load !== this.#load) { this.#runOut(); return; }
      if (!now.explored) continue;
      const isThere = now.explored.open && now.explored.sites.length > 0;
      if (isThere) this.#say(this.#cleaned(now.explored));
      misses = isThere ? 0 : misses + 1;
      if (misses >= 2) this.#runOut();
    }
  }

  #runOut() {
    if (this.#isEnded || !this.isLive) return;
    this.#set({ kind: 'over' });
    this.#close();
  }

  // ── Looking ──

  /** A site by its name, or the start of it. Without a name, the only one. */
  find(name) {
    const wanted = typeof name === 'string' ? name.toLowerCase().trim() : '';
    if (!wanted && this.names.length === 1) return this.names[0];
    const found = wanted ? this.names.find(one => one.toLowerCase() === wanted) ?? this.names.find(one => one.toLowerCase().startsWith(wanted)) : undefined;
    if (found) return found;
    throw fail(`${wanted ? `This world has no site called ${name}.` : 'Say which site.'} It has: ${this.names.join(', ')}.`);
  }

  /** That site for this reader ('you', 'assistant', 'walk' or 'mark'), made when it is first asked for. */
  site(name, reader) {
    if (!READERS.has(reader)) throw fail('It was not said who reads, so nothing was opened.');
    this.used = Date.now();
    const key = `${reader}|${name}`, there = this.#sites.get(key);
    if (there) {
      if (!there.isOver) return there;
      // One site can fail for a moment. Twice within a minute, and the copy is gone.
      const last = this.#lost.get(name);
      if (last && Date.now() - last < 60000) { this.#runOut(); throw fail(RUN_OUT); }
      this.#lost.set(name, Date.now());
      this.leave(name, reader);
    }
    const start = this.#starts.get(name);
    if (this.state.kind !== 'open' || !start) throw gone(name);
    const made = new WorldSite({ name, start, partition: this.#partition, reader, electron: this.#electron });
    this.#sites.set(key, made);
    return made;
  }

  /** The operator's page of a site, if there is one yet. For the window that shows it. */
  yours(name) { return this.#sites.get(`you|${name}`) ?? null; }

  /** Takes back what the operator's pages last said, because something newer is to be read there. */
  hush() {
    for (const [key, site] of this.#sites) {
      if (!key.startsWith('you|') || site.note === null) continue;
      site.note = null;
      site.onChange();
    }
  }

  /** Its page is not needed any more. */
  leave(name, reader) {
    const key = `${reader}|${name}`, site = this.#sites.get(key);
    if (!site) return;
    this.#sites.delete(key);
    site.end();
  }

  /** What this world is told by, worked out once. Empty when its pages could not be read. */
  mark() {
    if (this.#marking) return this.#marking;
    const mine = this.#markNow().then(mark => {
      if (!mark.length && this.#marking === mine) this.#marking = null;   // the next time may go better
      return mark;
    });
    this.#marking = mine;
    return mine;
  }

  async #markNow() {
    const pages = [];
    for (const name of this.names) {
      try { pages.push({ site: name, page: await this.site(name, 'mark').read(undefined, false) }); } catch { /* counted below */ }
      this.leave(name, 'mark');
    }
    // One that did not open would make two worlds look different that are not, and the other way round.
    return pages.length === this.names.length ? worldMark(pages) : [];
  }

  // ── Ending it ──

  /** Closes the Arena's window for the copy, and every page of it. */
  end() {
    if (this.#isEnded) return;
    this.#isEnded = true;
    if (this.isLive) this.#set({ kind: 'over' });
    this.#close();
  }

  /** Waits until the Arena's window is closed too. Before the app goes away, as its pages go with it. */
  async closed() { await this.#closing; }

  #close() {
    for (const site of this.#sites.values()) site.end();
    this.#sites.clear();
    const pageId = this.#pageId;
    this.#pageId = null;
    this.#closing = (async () => {
      for (let round = 0; pageId && round < 4; round += 1) {
        try { await this.#run(END, { pageId }); break; } catch (error) {
          // While a chat has Chrome the tab stays a moment longer. One that is gone already needs nothing.
          if (error.code !== 'busy') break;
          await pause(1500);
        }
      }
      try { await this.#electron().session.fromPartition(this.#partition).clearStorageData(); } catch { /* nothing was stored */ }
    })();
  }
}

module.exports = { WorldCopy, spotId, spotCode };
