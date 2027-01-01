'use strict';
/*
 * Author: Claude Opus 5.6; Claude Mythos 5.2 (31-Dec-2026: no limit on tabs, a page that holds nothing is let go, one look at
 *         all pages, reads that belong to no tab, and no tab is joined to the page of a world's copy)
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: The Swan layout's tabs in the shared Chrome, and its calls on them: `page` of window.mrgooseSwan. Joins each Swan
 *          tab to one Chrome tab by an id that does not change, tells the window when a page loads, moves or fails, and runs
 *          each call of page-calls.cjs on one tab and one challenge, one at a time, while the layout holds Chrome's turn.
 *          Never closes a tab it did not open. Presses nothing that sends: that is send.cjs.
 *          There can be as many tabs as the operator likes (docs/31-Dec-2026-mac-parity-plan.md, decision 3). `rest` lets go of
 *          the page of a tab that was left behind, after a look at the page itself: one with a run, with text, with a run that
 *          was not submitted or with a question stays. `glances` looks at every open page in one go. `read` asks the Arena what
 *          belongs to no tab, through any page that is open. The Arena pages that keep the copies of worlds (world.cjs) are
 *          no tabs: none is ever joined to a tab, looked at or asked.
 *          register() is called by ipc.cjs and also starts the live picture (page-picture.cjs).
 * SRP/DRY check: Pass - Chrome and its lock are playwright-bridge.cjs and chrome-lock.cjs as they are. The tabs of
 *          playwright-arena.js are one for each try, a different idea, and stay with the standard layout.
 */
const { fail } = require('./problem.cjs');
const { PageDriver } = require('./page-driver.cjs');
const { ChromeHold } = require('./chrome-hold.cjs');
const { PageWork, codeOf } = require('./page-work.cjs');
const { CALLS, READS } = require('./page-calls.cjs');

const CLOSED = 'That tab was closed.';
const LOOK_PATIENCE = 3000;   // for work that only waits behind the layout's own: longer than that and it is tried another time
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
/** Closes the page of a tab that was left behind, if the page itself holds nothing: no run, no text, nothing to submit, no question,
 *  and no chat that can go on, unless `leavingChat` says that the tab can do without it. */
const REST = async (swan, { pageId, isOurs, leavingChat }) => {
  const tab = swan.need(pageId);
  await swan.attach(tab);
  // Only a page of the Arena can hold something of the operator's. Any other one has no helper to ask.
  if (tab.page.url().startsWith(`${swan.HOME}/`) && !tab.failed) {
    let seen;
    try { seen = await swan.ask(tab, 'glance', [], { ms: 5000 }); } catch { return { rested: false, closed: false, why: 'The page did not answer, so it stays open.' }; }
    const why = seen.running ? 'A run is still going on that page, so it stays open.'
      : seen.filled || seen.folded ? 'That page has text in its form, so it stays open.'
      : seen.unjudged > 0 || seen.handIn ? 'That page has a run that was not submitted yet, so it stays open.'
      : seen.asks ? 'That page is asking something, so it stays open.'
      : seen.chat?.begun && seen.chat.goesOn && !leavingChat ? 'That page is in a chat that can go on, so it stays open.' : null;
    if (why) return { rested: false, closed: false, why };
  }
  // A tab that was only joined is let go of and stays in Chrome. Chrome itself would go with its last tab.
  if (!isOurs) return { rested: true, closed: false };
  if (swan.isLast()) return { rested: false, closed: false, why: 'It is the last tab of the Arena browser, which stays open.' };
  await tab.page.close();
  return { rested: true, closed: true };
};
/** One look at each page that shows a challenge, all at the same time. A page that is loading or does not answer is left out. */
const GLANCES = async (swan, { pages }) => Promise.all(pages.map(async (pageId) => {
  try {
    const tab = swan.need(pageId);
    await swan.attach(tab);
    const slug = swan.slugOf(tab.page.url()), { load } = tab;
    if (!slug || tab.loading || tab.failed) return null;
    const glance = await swan.ask(tab, 'glance', [], { ms: 4000 });
    return tab.load === load ? { pageId, slug, load, glance } : null;
  } catch { return null; }
}));
/** One question that only reads from the Arena, through the first of these pages that is there. */
const READ = async (swan, { pages, name, values, ms }) => {
  if (!['challenges', 'challenge', 'attempts', 'steps'].includes(name)) throw swan.trouble('The app asked the Arena for something it does not know.');
  for (const pageId of pages) {
    let tab;
    try { tab = swan.need(pageId); await swan.attach(tab); } catch { continue; }
    if (!tab.page.url().startsWith(`${swan.HOME}/`) || tab.failed) continue;
    return swan.ask(tab, name, values, { ms });
  }
  throw swan.trouble('No page of the Arena is open. Open a tab on the Arena screen first.');
};

const checkedId = value => { if (typeof value !== 'string' || !ID.test(value)) throw fail('The app named no tab, so nothing was done.'); return value; };
const checkedSlug = value => { if (typeof value !== 'string' || !SLUG.test(value)) throw fail('The app named no challenge, so nothing was done.'); return value; };

class SwanBridge {
  /** `emit(event, value)`: to the window. `pinned(challenge, run)`: MrGoose's own hold on one challenge. */
  /** `otherPages()`: pages of Chrome that belong to another part, such as a world's copy. */
  constructor({ playwright, turns, pinned = (_, run) => run(), emit = () => {}, otherPages = () => [] }) {
    this.playwright = playwright;
    this.pinned = pinned;
    this.emit = emit;
    this.otherPages = otherPages;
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
      if (!page && tab.isLettingGo) continue;   // `rest` closed it on purpose, and the tab is not told that it was closed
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
      const request = { pageId: old?.pageId ?? null, isOurs: old?.isOurs === true, slug, taken: [...others.map(([, tab]) => tab.pageId), ...this.otherPages()], leave: leave === true };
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

  /**
   * Lets go of the page of a tab that was left behind, so that Chrome can give its memory back. The Swan tab itself stays with
   * the client, and `open` brings its page back. Nothing is closed when the page holds something: `why` says what.
   * `leavingChat`: a chat that can go on does not keep the page open, because the client knows how to get back to it.
   */
  async rest({ tabId, leavingChat } = {}) {
    const tab = this.tabs.get(checkedId(tabId));
    if (!tab?.pageId) { this.tabs.delete(tabId); return { rested: true, closed: false }; }
    return this.alone(async () => {
      if (this.tabs.get(tabId) !== tab || !tab.pageId) return { rested: !this.tabs.get(tabId)?.pageId, closed: false };
      let answer;
      tab.isLettingGo = true;
      try { answer = await this.driver.run(REST, { pageId: tab.pageId, isOurs: tab.isOurs, leavingChat: leavingChat === true }); } catch (error) {
        if (error.code !== 'closed') throw error;
        answer = { rested: true, closed: false };   // it was closed in Chrome since
      } finally { tab.isLettingGo = false; }
      if (answer.rested && this.tabs.get(tabId) === tab) this.tabs.delete(tabId);
      return answer;
    }, LOOK_PATIENCE);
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

  /**
   * How every tab is doing whose page shows a challenge, with one question to Chrome for all of them. It only looks, so it
   * runs beside the layout's own work, as the picture does. `slug` and `load` say which page was looked at.
   */
  async glances() {
    this.isResting = false;
    const open = [...this.tabs].filter(([, tab]) => tab.pageId);
    if (!open.length) return [];
    const seen = await this.hold.share(() => this.driver.run(GLANCES, { pages: open.map(([, tab]) => tab.pageId) }));
    return seen.flatMap(one => {
      const tabId = one && open.find(([, tab]) => tab.pageId === one.pageId)?.[0];
      return tabId ? [{ tabId, slug: one.slug, load: one.load, glance: one.glance }] : [];
    });
  }

  /**
   * One of READS in page-calls.cjs: a question that sends only GET and belongs to no tab, such as the Arena's list of
   * challenges or the briefs of a challenge that no tab shows. Any open Arena page asks it, beside the layout's own work.
   */
  async read(name, input) {
    if (typeof name !== 'string' || !Object.hasOwn(READS, name)) throw fail('The app asked the Arena for something it does not know.');
    const { take, run } = READS[name], clean = take(input ?? {}), { era } = this;
    this.isResting = false;
    const get = async (action, values = [], ms = 20000) => {
      if (era !== this.era) throw fail('That was stopped.', 'cancelled');
      const pages = [...this.tabs.values()].filter(tab => tab.pageId).map(tab => tab.pageId);
      if (!pages.length) throw fail('No page of the Arena is open. Open a tab on the Arena screen first.');
      const answer = await this.hold.share(() => this.driver.run(READ, { pages, name: action, values, ms }));
      if (answer.problem) throw fail(answer.problem, codeOf(answer.problem));
      return answer;
    };
    return run({ get }, clean);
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
    bridge = new SwanBridge({
      playwright: context.playwright, turns: context.turns, pinned: context.pinned, emit: (event, value) => context.emit('page', event, value),
      // Asked for at each opening of a tab and not at the start, because world.cjs itself begins with this file.
      otherPages: () => { try { return require('./world.cjs').pagesOf(context); } catch { return []; } },
    });
    context.whenOff(() => bridge.stopAll());
    bridges.set(context, bridge);
  }
  return bridge;
}

function register(context) {
  const bridge = bridgeOf(context);
  context.handle('page', 'open', request => bridge.open(request));
  context.handle('page', 'close', request => bridge.close(request));
  context.handle('page', 'rest', request => bridge.rest(request));
  context.handle('page', 'glances', () => bridge.glances());
  context.handle('page', 'read', (name, input) => bridge.read(name, input));
  context.handle('page', 'reload', (pin, leave) => bridge.reload(pin, leave));
  context.handle('page', 'states', () => bridge.states());
  context.handle('page', 'bringForward', request => bridge.bringForward(request));
  context.handle('page', 'call', (name, pin, input, callId) => bridge.call(name, pin, input, callId));
  context.handle('page', 'stop', callId => bridge.stop(callId));
  require('./page-picture.cjs').registerPicture(context, bridge);
}

module.exports = { register, SwanBridge, bridgeOf };
