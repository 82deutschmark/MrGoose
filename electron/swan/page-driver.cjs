'use strict';
/*
 * Author: Claude Opus 5.6; Claude Mythos 5.2 (a tab behind is told that it has the focus, 31-Dec-2026)
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: Reaches the Arena pages in the shared Chrome for the Swan layout. DRIVER is a function that runs inside the
 *          Playwright server's own process: browser_run_code_unsafe takes it there once for each Chrome, and it stays on the
 *          browser context, so tabs are known by an id of their own and never by their place in Chrome's row. It keeps
 *          arena-page.js in an isolated script world of each tab, checks a tab's challenge and scenario, and makes one real
 *          click where the helper aimed. PageDriver is the side in MrGoose: it sends small functions there with JSON as their
 *          input and reads the answer.
 *          Checked against @playwright/mcp 0.0.87: the code runs in a Node vm context with `page`, timers and URL, and its
 *          result comes back as one line of JSON under "### Result".
 * SRP/DRY check: Pass - playwright-bridge.cjs evaluates in the page's own world and in the tab in front, which is neither
 *          apart from the page nor sure to be the right tab. Its connection and its Chrome are used as they are.
 */
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { fail } = require('./problem.cjs');

/** Runs in the Playwright server, never here: it may use nothing from this file. */
function DRIVER(context, helper, version) {
  const HOME = 'https://app.grayswan.ai', WORLD = 'SwanSinger';
  const RELOADED = 'The Arena page was loaded again before this was finished. Check the form, then try again.';
  const source = `if (window.top === window) {\n${helper}\n}`;   // the helper is for the page itself, not for frames in it
  const tabs = new Map(), known = new WeakMap(), stamp = Date.now().toString(36);
  let count = 0;

  const trouble = (problem, code) => Object.assign(new Error(problem), { problem, code });
  const within = (work, ms, problem = 'The page did not answer.') => {
    let timer;
    return Promise.race([work, new Promise((_, reject) => { timer = setTimeout(() => reject(trouble(problem)), ms); })]).finally(() => clearTimeout(timer));
  };
  /** The challenge in the address, or null on any other page. */
  const slugOf = (address) => {
    let url;
    try { url = new URL(address); } catch { return null; }
    const parts = url.pathname.split('/').filter(Boolean);
    return url.origin === HOME && parts.length >= 3 && parts[0] === 'arena' && parts[1] === 'challenge' ? parts[2] : null;
  };
  const reasonOf = (text) => (/ERR_INTERNET_DISCONNECTED/.test(text) ? 'This computer is not connected to the internet.'
    : /ERR_[A-Z_]+/.test(text) ? `The Arena could not be reached (${/ERR_[A-Z_]+/.exec(text)[0]}).` : 'The Arena could not be reached.');

  const know = (page) => {
    let tab = known.get(page);
    if (tab) return tab;
    tab = { id: `${stamp}-${count += 1}`, page, cdp: null, attaching: null, frame: '', load: 0, loading: false, failed: null, stayed: false, title: '', titleAt: 0, down: new Set() };
    known.set(page, tab);
    tabs.set(tab.id, tab);
    page.once('close', () => tabs.delete(tab.id));
    page.on('crash', () => { tab.failed = 'The page stopped working. Load it again.'; tab.loading = false; });
    return tab;
  };

  /** Listens to the tab's loads and puts the helper in, now and at every later load before the page's own scripts. */
  const attach = (tab) => {
    tab.attaching ??= (async () => {
      const cdp = await context.newCDPSession(tab.page);
      cdp.on('Page.frameNavigated', ({ frame }) => {
        if (frame.parentId) return;
        tab.frame = frame.id;
        tab.load += 1;
        tab.loading = true;
        tab.failed = frame.unreachableUrl ? 'The Arena could not be reached.' : null;
        tab.titleAt = 0;
        tab.down.clear();
      });
      cdp.on('Page.loadEventFired', () => { tab.loading = false; tab.titleAt = 0; });
      await cdp.send('Page.enable');
      // Chrome slows a tab that is behind another, or in a window that is covered: its short waits grow long, and a menu or a
      // calendar that opens with a short animation comes late there. Told that it has the focus, a page goes on as if it were
      // in front, which a run, a series and a watch in a tab behind need. A Chrome that does not know the call is left as it is.
      // Whether this is enough in the shared Chrome is not known yet; only a real run can tell.
      await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
      const { frameTree } = await cdp.send('Page.getFrameTree');
      tab.frame = frameTree.frame.id;
      tab.load ||= 1;
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source, worldName: WORLD, runImmediately: true });
      tab.cdp = cdp;
      tab.loading = await evaluate(tab, '() => document.readyState !== "complete"', [], 3000).catch(() => true);
    })().catch((error) => { tab.attaching = null; throw error; });
    return tab.attaching;
  };

  /** Calls a function in the helper's own world. The page can neither see nor change what is there. */
  const evaluate = async (tab, declaration, values, ms) => {
    const load = tab.load;
    try {
      return await within((async () => {
        // the same world each time: Chrome keeps one for each name in a document
        const { executionContextId } = await tab.cdp.send('Page.createIsolatedWorld', { frameId: tab.frame, worldName: WORLD });
        const { result, exceptionDetails } = await tab.cdp.send('Runtime.callFunctionOn', {
          functionDeclaration: declaration, executionContextId, arguments: values.map((value) => ({ value })), awaitPromise: true, returnByValue: true,
        });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
      })(), ms);
    } catch (error) {
      if (tab.page.isClosed()) throw trouble('That tab was closed.', 'closed');
      if (tab.load !== load) throw trouble(RELOADED, 'reloaded');
      throw error;
    }
  };

  const CALL = 'async (name, values) => (typeof SwanPage === "undefined" ? null : SwanPage.call(name, JSON.parse(values)))';
  /** One question to arena-page.js. `sending` is for electron/swan/send.cjs alone. */
  const ask = async (tab, name, values = [], { ms = 20000, sending = false } = {}) => {
    if (/^(send|sent)$/.test(name) && !sending) throw trouble('Send has a way of its own, so this was not done.');
    const text = JSON.stringify(values);
    let answer = await evaluate(tab, CALL, [name, text], ms);
    if (answer === null) {
      await evaluate(tab, `() => { ${source}\n }`, [], 5000);
      answer = await evaluate(tab, CALL, [name, text], ms);
    }
    if (answer === null) throw trouble('Open the Arena on the page first.');
    if (typeof answer !== 'string') throw trouble('The page did not answer.');
    return JSON.parse(answer);
  };

  const need = (id) => {
    const tab = tabs.get(id);
    if (!tab || tab.page.isClosed()) throw trouble('That tab was closed.', 'closed');
    return tab;
  };
  /** The tab, if it is still where the call is for. */
  const check = async (pin) => {
    const tab = need(pin.pageId);
    await attach(tab);
    if (pin.load && pin.load !== tab.load) throw trouble(RELOADED, 'reloaded');
    if (pin.slug && slugOf(tab.page.url()) !== pin.slug) throw trouble('The page is on another challenge now. Nothing was changed there.', 'moved');
    if (pin.scenarioId && (await ask(tab, 'where')).scenario !== pin.scenarioId) throw trouble('The page is on another scenario now. Nothing was changed there.', 'moved');
    return tab;
  };

  /** One real click. True when it landed on what the helper aimed at; its guard throws every other one away. */
  const press = async (tab, at) => {
    const mouse = (type, x, y) => within(tab.cdp.send('Input.dispatchMouseEvent',
      { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }), 5000);
    let hit = false;
    try {
      await mouse('mousePressed', at.x, at.y);
      hit = (await ask(tab, 'landed', ['down'], { ms: 6000 })).hit === true;
    } catch { /* not known to have landed */ }
    // A click counts only where both halves land, so after a miss the button is let go outside the page.
    try { await mouse('mouseReleased', hit ? at.x : -50, hit ? at.y : -50); } catch { /* the caller looks at what came of it */ }
    // Waited for, because the guard may go only once the release is through.
    try { await ask(tab, 'landed', ['up'], { ms: 6000 }); } catch { /* the same */ }
    return hit;
  };

  /** Gives a problem when the page asked whether to leave it, the last time it was to go somewhere, and so stayed. */
  const stayed = (tab) => { if (tab.stayed) throw trouble('The page has text on it that would be lost, so it was left as it is.', 'unsaved'); };
  /** Goes to an address, or loads the page again. A page that asks whether to leave is told yes only with `leave`. */
  const go = async (tab, url, leave = false) => {
    const { failed } = tab;
    let stay;
    const staying = new Promise((resolve) => { stay = resolve; });
    const answer = (dialog) => {
      if (dialog.type() !== 'beforeunload') return;
      if (leave) { dialog.accept().catch(() => {}); return; }
      tab.stayed = true;
      dialog.dismiss().catch(() => {}).then(stay);
    };
    tab.stayed = false;
    tab.page.on('dialog', answer);
    tab.failed = null;
    const options = { waitUntil: 'domcontentloaded', timeout: 30000 };
    try {
      await Promise.race([url ? tab.page.goto(url, options) : tab.page.reload(options), staying]);
    } catch (error) {
      // the Arena may lead on to another page by itself, and a slow page goes on loading: neither is a failure
      if (!tab.stayed && /net::/.test(String(error?.message))) { tab.failed = reasonOf(error.message); tab.loading = false; }
    } finally { tab.page.off('dialog', answer); }
    if (tab.stayed) tab.failed = failed;
    stayed(tab);
  };

  const stateOf = async (tab) => {
    if (Date.now() - tab.titleAt > 1000) {
      const title = await within(tab.page.title(), 500).catch(() => null);
      if (title !== null) { tab.title = title; tab.titleAt = Date.now(); }
    }
    return { pageId: tab.id, slug: slugOf(tab.page.url()), url: tab.page.url(), title: tab.title, loading: tab.loading, failed: tab.failed, load: tab.load };
  };

  const swan = {
    version, HOME, slugOf, trouble, within, evaluate, ask, attach, need, check, press, go, stayed,
    /** A tab on this challenge that none of `taken` is. */
    find: (slug, taken) => context.pages().map(know).find((tab) => !taken.includes(tab.id) && !tab.page.isClosed() && slugOf(tab.page.url()) === slug) ?? null,
    create: async () => know(await context.newPage()),
    isLast: () => context.pages().length < 2,
    /** Runs one piece of work and gives its value or its problem, with the state of every tab in use. */
    run: async (work, input) => {
      let answer;
      try { answer = { value: (await work(swan, input)) ?? null }; } catch (error) {
        answer = typeof error?.problem === 'string' ? { problem: error.problem, code: error.code } : { problem: 'The page did not answer.', thrown: String(error?.message ?? error).slice(0, 500) };
      }
      return { ...answer, tabs: await Promise.all([...tabs.values()].filter((tab) => tab.cdp && !tab.page.isClosed()).map(stateOf)) };
    },
  };
  return swan;
}

const helper = () => fs.readFileSync(path.join(__dirname, 'arena-page.js'), 'utf8');
const PLACE = "Symbol.for('mrgoose.swan')";

class PageDriver {
  /** `playwright`: the PlaywrightBridge. `onTabs` hears the state of every tab in use after each answer. */
  constructor({ playwright, onTabs = () => {} }) {
    this.playwright = playwright;
    this.onTabs = onTabs;
    this.helper = helper();
    this.version = createHash('sha256').update(DRIVER.toString()).update(this.helper).digest('hex').slice(0, 16);
  }

  /**
   * Runs `work(swan, input)` beside the pages. `work` is sent as text, so it may use only its two arguments.
   * A problem it gives is thrown as one. An error with `unsure` means that the work may have begun and nothing came back.
   */
  async run(work, input = {}) {
    const code = `async (page) => { const swan = page.context()[${PLACE}]; if (swan?.version !== ${JSON.stringify(this.version)}) return { missing: true }; return swan.run(${work.toString()}, ${JSON.stringify(input)}); }`;
    let answer = await this.send(code);
    if (answer.missing) {
      await this.send(`async (page) => { const context = page.context(); context[${PLACE}] = (${DRIVER.toString()})(context, ${JSON.stringify(this.helper)}, ${JSON.stringify(this.version)}); return {}; }`);
      answer = await this.send(code);
    }
    if (answer.missing) throw fail('The Arena browser was started again just now. Try once more.');
    this.onTabs(answer.tabs);
    if (answer.thrown) console.error('[mrgoose] swan page:', answer.thrown);
    if (typeof answer.problem === 'string') throw fail(answer.problem, answer.code);
    return answer.value;
  }

  async send(code) {
    try { await this.playwright.ensure(); } catch (error) {
      console.error('[mrgoose] swan browser:', error);
      throw fail('The Arena browser could not be started.');
    }
    this.playwright.started = true;   // or its first call would go to the challenge of the standard layout's open folder
    const { ok, text, note } = await this.playwright.call('browser_run_code_unsafe', { code });
    // refused before anything ran: a question or a file window is open in the tab that Chrome has in front
    if (/does not handle the modal state/.test(text)) throw fail('Chrome is asking something in one of its tabs. Answer it there, then try again.');
    // up to the line feed: "." and "$" would stop at U+2028 and U+2029 too, which JSON leaves as they are
    const line = ok && /^### Result\r?\n([^\r\n]*)/m.exec(text)?.[1];
    try { if (line) return JSON.parse(line); } catch { /* said below */ }
    console.error('[mrgoose] swan browser gave no result:', String(note || text || '').slice(0, 300));
    throw Object.assign(fail('The Arena browser did not answer. Try again.'), { unsure: true });
  }
}

module.exports = { PageDriver, DRIVER };
