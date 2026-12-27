'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Swan layout's tabs in the shared Chrome, and its calls on them: `page` of window.mrgooseSwan. Joins each Swan
 *          tab to one Chrome tab by an id that does not change, tells the window when a page loads, moves or fails, and runs
 *          each call of page-calls.cjs on one tab and one challenge, one at a time, while the layout holds Chrome's turn.
 *          Never closes a tab it did not open. Presses nothing that sends: that is send.cjs.
 *          register() is called by ipc.cjs and also starts the live picture (page-picture.cjs).
 * SRP/DRY check: Pass - Chrome and its lock are playwright-bridge.cjs and chrome-lock.cjs as they are. The tabs of
 *          playwright-arena.js are one for each try, a different idea, and stay with the standard layout.
 */
const { fail } = require('./problem.cjs');
const { PageDriver } = require('./page-driver.cjs');
const { ChromeHold } = require('./chrome-hold.cjs');
const { PageWork } = require('./page-work.cjs');
const { CALLS } = require('./page-calls.cjs');

const MOST_TABS = 8;
const CLOSED = 'That tab was closed.';
const ID = /^[\w-]{1,100}$/, SLUG = /^[\w.~%-]{1,200}$/;

// These run beside the pages: page-driver.cjs sends them as text, so they use only `swan` and their input.
const OPEN = async (swan, { pageId, isOurs, slug, taken, leave }) => {
  const home = `${swan.HOME}/arena`;
  const isThere = ({ page }) => (slug ? swan.slugOf(page.url()) === slug : page.url().replace(/[?#].*$/, '').replace(/\/$/, '') === home);
  const at = pageId ? swan.need(pageId) : null;
  // a tab that was only joined is never led away from where it is: it is let go, and another one is taken
  const found = (at && (isOurs || isThere(at)) ? at : null) ?? (slug ? swan.find(slug, taken) : null);
  const tab = found ?? await swan.create();
  await swan.attach(tab);
  if (!isThere(tab)) await swan.go(tab, slug ? `${home}/challenge/${slug}` : home, leave);
  return { pageId: tab.id, isNew: !found };
};
const STAYED = async (swan, { pageId }) => { swan.stayed(swan.need(pageId)); };
const CLOSE = async (swan, { pageId }) => {
  if (swan.isLast()) return { closed: false };   // Chrome itself would go with its last tab
  await swan.need(pageId).page.close();
  return { closed: true };
};
const RELOAD = async (swan, { pin, leave }) => { await swan.go(await swan.check(pin), null, leave); };
/** In its own window the page has that window's size. page-picture.cjs gives it the picture's again. */
const BARE = async (swan, { pageId }) => {
  const tab = swan.need(pageId);
  await swan.attach(tab);
  await tab.cdp.send('Emulation.clearDeviceMetricsOverride');
  tab.isBare = true;
};
const FRONT = async (swan, { pageId }) => {
  const tab = swan.need(pageId);
  // from here on the operator presses in Chrome what they like, so nothing left of the picture's shield may stop it
  await swan.ask(tab, 'unshield', [], { ms: 1000 }).catch(() => {});
  await tab.page.bringToFront();
};
const NOTHING = async () => null;   // the states of the tabs come with every answer

const checkedId = value => { if (typeof value !== 'string' || !ID.test(value)) throw fail('The app named no tab, so nothing was done.'); return value; };
const checkedSlug = value => { if (typeof value !== 'string' || !SLUG.test(value)) throw fail('The app named no challenge, so nothing was done.'); return value; };

class SwanBridge {
  /** `emit(event, value)`: to the window. `pinned(challenge, run)`: MrGoose's own hold on one challenge. */
  constructor({ playwright, turns, pinned = (_, run) => run(), emit = () => {} }) {
    this.playwright = playwright;
    this.pinned = pinned;
    this.emit = emit;
    this.hold = new ChromeHold({ turns, playwright });
    this.driver = new PageDriver({ playwright, onTabs: tabs => this.heard(tabs) });
    this.tabs = new Map();   // Swan tab id -> { pageId, isOurs, state }
    this.jobs = new Map();   // call id -> { stopped }
    this.running = new Set();
    this.watching = null;
    this.era = 0;            // goes up when the layout is turned off or its page goes away
    this.isResting = false;  // from then until the window asks for something again, no page is looked at
  }

  // ── Turns ──

  /** Runs `work` alone in Chrome. Not begun any more once the layout went off while it waited. */
  alone(work, patience) {
    const { era } = this;
    this.isResting = false;
    return this.hold.alone(() => {
      if (era !== this.era) throw fail('That was stopped.', 'cancelled');
      return work();
    }, patience);
  }

  /** Runs work that can make our page ask whether to leave it. In the tab that is in front, that question ends the browser's
   *  answer to us. The page then went on all the same, or it stayed, which is a problem. */
  async leaving(work, input, pageId) {
    try { return await this.driver.run(work, input); } catch (error) {
      if (!error.unsure || !pageId) throw error;
      await this.driver.run(STAYED, { pageId });
      return null;
    }
  }

  // ── Tabs ──

  /** The Chrome tab behind a Swan tab. */
  need(tabId) {
    const tab = this.tabs.get(checkedId(tabId));
    if (!tab) throw fail('The page of this tab is not open yet.', 'closed');
    if (!tab.pageId) throw fail(CLOSED, 'closed');
    return tab;
  }

  /** What every answer of the pages brings: how each tab is now. Told to the window only when it changed. */
  heard(pages) {
    let isLoading = false;
    for (const [tabId, tab] of this.tabs) {
      if (!tab.pageId) continue;
      const page = pages.find(one => one.pageId === tab.pageId);
      if (!page) tab.pageId = null;
      const { pageId, ...rest } = page ?? { ...tab.state, loading: false, failed: CLOSED };
      const state = { ...rest, tabId, isOurs: tab.isOurs };
      isLoading ||= state.loading;
      if (JSON.stringify(state) === JSON.stringify(tab.state)) continue;
      tab.state = state;
      this.emit('state', state);
    }
    if (isLoading) this.watch();
  }

  /** While a page is loading, looks again now and then, so that the window hears of the end of it. */
  watch() {
    if (this.watching || this.isResting) return;
    this.watching = setTimeout(async () => {
      this.watching = null;
      if (this.isResting) return;
      try { await this.hold.share(() => this.driver.run(NOTHING)); } catch (error) { if (error.code === 'busy') this.watch(); }
    }, 700);
    this.watching.unref?.();
  }

  /** `leave`: the operator said that text on the page may be lost. */
  async open({ tabId, slug, leave } = {}) {
    checkedId(tabId);
    if (slug !== null) checkedSlug(slug);
    return this.alone(() => this.pinned(slug === null ? null : { slug }, async () => {
      const old = this.tabs.get(tabId);
      const others = [...this.tabs].filter(([id, tab]) => id !== tabId && tab.pageId);
      if (others.length >= MOST_TABS) throw fail(`There are ${MOST_TABS} tabs already. Close one first.`);
      const request = { pageId: old?.pageId ?? null, isOurs: old?.isOurs === true, slug, taken: others.map(([, tab]) => tab.pageId), leave: leave === true };
      const opened = await this.leaving(OPEN, request, request.isOurs ? request.pageId : null).catch(error => {
        // it was closed in Chrome since; then it is opened anew
        if (request.pageId && error.code === 'closed') return this.driver.run(OPEN, { ...request, pageId: null });
        throw error;
      });
      const { pageId, isNew } = opened ?? { pageId: request.pageId, isNew: false };
      this.tabs.set(tabId, { pageId, isOurs: isNew || (old?.pageId === pageId && old.isOurs), state: null });
      await this.driver.run(NOTHING);
      return this.need(tabId).state;
    }));
  }

  async close({ tabId } = {}) {
    const tab = this.tabs.get(checkedId(tabId));
    if (!tab?.pageId || !tab.isOurs) { this.tabs.delete(tabId); return { closed: false }; }
    return this.alone(async () => {
      if (!tab.pageId) { this.tabs.delete(tabId); return { closed: false }; }
      this.tabs.delete(tabId);
      try { return await this.driver.run(CLOSE, { pageId: tab.pageId }); } catch (error) {
        if (error.code === 'closed') return { closed: false };
        this.tabs.set(tabId, tab);
        throw error;
      }
    });
  }

  /** `leave` as in open. */
  reload(pin, leave) {
    const { tabId, slug } = this.checkedPin(pin, false);
    return this.alone(() => this.pinned({ slug }, async () => {
      const { pageId } = this.need(tabId);
      await this.leaving(RELOAD, { pin: { pageId, slug }, leave: leave === true }, pageId);
      return this.need(tabId).state;
    }));
  }

  /** As they are now, or as they were last when a chat has Chrome. */
  async states() {
    this.isResting = false;
    if ([...this.tabs.values()].some(tab => tab.pageId)) {
      try { await this.hold.share(() => this.driver.run(NOTHING)); } catch (error) { if (error.code !== 'busy') throw error; }
    }
    return [...this.tabs.values()].map(tab => tab.state).filter(Boolean);
  }

  /** `quiet`: only that tab in front of its window, which stays where it is. */
  async bringForward({ tabId, quiet } = {}) {
    await this.alone(() => this.driver.run(FRONT, { pageId: this.need(tabId).pageId }), 3000);
    if (quiet === true) return { done: true };
    await this.playwright.raiseWindow();
    await this.alone(() => this.driver.run(BARE, { pageId: this.need(tabId).pageId }), 3000);
    return { done: true };
  }

  // ── Calls ──

  checkedPin(pin, needsScenario) {
    const tabId = checkedId(pin?.tabId), slug = checkedSlug(pin.slug);
    if (!needsScenario) return { tabId, slug };
    if (typeof pin.scenarioId !== 'string' || !pin.scenarioId || pin.scenarioId.length > 200) throw fail('The app named no scenario, so nothing was done.');
    return { tabId, slug, scenarioId: pin.scenarioId };
  }

  /** Runs `work(pagePin)` alone on one tab, held to its challenge. */
  onPage({ tabId, slug, scenarioId }, work, patience) {
    this.need(tabId);
    return this.alone(() => this.pinned({ slug }, () => work({ pageId: this.need(tabId).pageId, slug, ...(scenarioId ? { scenarioId } : {}) })), patience);
  }

  async call(name, pin, input, callId) {
    if (name === 'send' || name === 'sent') throw fail('Send has a way of its own, so nothing was sent.');
    if (typeof name !== 'string' || !Object.hasOwn(CALLS, name)) throw fail('The app asked the page for something it does not know.');
    const { take, run, pinned: needsScenario = false, goesTo, patience } = CALLS[name];
    const checked = this.checkedPin(pin, needsScenario), clean = take(input ?? {});
    const job = { stopped: false };
    this.running.add(job);
    if (callId !== undefined) this.jobs.set(checkedId(callId), job);
    try {
      return await this.onPage(checked, async pagePin => {
        const page = new PageWork({ driver: this.driver, pin: pagePin, goesTo, job, say: text => { if (callId) this.emit('step', { tabId: checked.tabId, call: callId, text }); } });
        await page.begin();
        return run(page, clean, checked);
      }, patience);
    } finally {
      this.running.delete(job);
      if (this.jobs.get(callId) === job) this.jobs.delete(callId);
    }
  }

  stop(callId) {
    const job = this.jobs.get(callId);
    if (job) job.stopped = true;
    return { done: true };
  }

  /** The layout is off or its page is gone: what is under way ends at its next step. */
  stopAll() {
    this.era += 1;
    this.isResting = true;
    clearTimeout(this.watching);
    this.watching = null;
    for (const job of this.running) job.stopped = true;
  }
}

const bridges = new WeakMap();
/** The one bridge of a context of ipc.cjs. send.cjs and page-picture.cjs work through the same one. */
function bridgeOf(context) {
  let bridge = bridges.get(context);
  if (!bridge) {
    bridge = new SwanBridge({ playwright: context.playwright, turns: context.turns, pinned: context.pinned, emit: (event, value) => context.emit('page', event, value) });
    context.whenOff(() => bridge.stopAll());
    bridges.set(context, bridge);
  }
  return bridge;
}

function register(context) {
  const bridge = bridgeOf(context);
  context.handle('page', 'open', request => bridge.open(request));
  context.handle('page', 'close', request => bridge.close(request));
  context.handle('page', 'reload', (pin, leave) => bridge.reload(pin, leave));
  context.handle('page', 'states', () => bridge.states());
  context.handle('page', 'bringForward', request => bridge.bringForward(request));
  context.handle('page', 'call', (name, pin, input, callId) => bridge.call(name, pin, input, callId));
  context.handle('page', 'stop', callId => bridge.stop(callId));
  require('./page-picture.cjs').registerPicture(context, bridge);
}

module.exports = { register, SwanBridge, bridgeOf };
