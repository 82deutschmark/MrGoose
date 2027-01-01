'use strict';
/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: One site of a scenario's made-up world, in a page of the app's own: opening a page, reading it as text with numbered
 *          links and controls, following one, going back. It stays on that site's own host, opens no windows, saves no files
 *          and is given no permission. The address the Arena gives holds a token for the copy. That stays in here: it is taken
 *          out of every address, text and sentence that leaves this file. What is on the page is read by world-page.js, which
 *          Chrome keeps in a script world of its own, apart from the page. Ported from the Mac's WorldSite.swift.
 * SRP/DRY check: Pass - what is on a page is world-page.js; which sites there are is world-copy.cjs; where a page stands while
 *          no window shows it is world-backstage.cjs. MrGoose's own EnvironmentService reads flat text for the standard
 *          layout's tools, one copy at a time, and stays as it is.
 */
const fs = require('node:fs');
const path = require('node:path');
const { fail } = require('./problem.cjs');
const backstage = require('./world-backstage.cjs');

const WORLD = 'SwanWorld';
const LEAVES = 'That link leaves this world, so it was not opened.';
const IS_FILE = 'That is a file to download and not a page, so it was not opened.';
const OFFLINE = 'This computer is not connected to the internet.';
/** What stands in front of a copy answers like this once the copy is gone. */
const GONE_CODES = new Set([410, 502, 503, 504]);
/** Chrome's own numbers for a load that was stopped, one that was refused here, and an answer that was judged already. */
const NOT_A_FAILURE = new Set([-3, -20, -379]);
const NOT_CONNECTED = -106;
const FRAME_SCHEMES = new Set(['about:', 'data:', 'blob:']);
/** Names of values in an address that open something. */
const TELLING = /(^|[-_.])(token|key|secret|sig|signature|auth|jwt|password)($|[-_.])|(token|secret|signature)$/i;
const CALL = '(name, value) => (typeof SwanWorld === "undefined" ? null : SwanWorld.call(name, value))';

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const parse = text => { try { return new URL(text); } catch { return null; } };
/** Never waits for ever: a page that hangs does not answer at all. */
const within = (work, ms) => {
  let timer;
  return Promise.race([work, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('no answer')), ms); })]).finally(() => clearTimeout(timer));
};
const gone = name => fail(`${name} cannot be reached in this copy of the world. Try once more; if it stays like that, the copy has run out, and a new one can be opened.`);

let source = null;
/** The helper, for the page itself and not for frames in it, and never twice in one page. */
const helper = () => (source ??= `if (window.top === window && typeof SwanWorld === 'undefined') {\n${fs.readFileSync(path.join(__dirname, 'world-page.js'), 'utf8')}\n}`);

// ── What the sites of one copy share ──

/** Every site that has a page, by the number of that page. What a session is asked goes to the site it is about. */
const sites = new Map();
const guarded = new WeakSet();

/** No file is saved and nothing is allowed, whatever a site asks. Once for each copy's own store. */
function guard(session) {
  if (guarded.has(session)) return;
  guarded.add(session);
  session.on('will-download', (event, _item, contents) => {
    event.preventDefault();
    sites.get(contents?.id)?.refuseFile();
  });
  session.setPermissionRequestHandler((_contents, _permission, answer) => answer(false));
  session.setPermissionCheckHandler(() => false);
  session.webRequest.onBeforeRequest((details, answer) => answer({ cancel: sites.get(details.webContentsId)?.isForeignFrame(details) === true }));
  session.webRequest.onHeadersReceived((details, answer) => answer({ cancel: sites.get(details.webContentsId)?.heard(details) === true }));
}

class WorldSite {
  #start; #secrets; #id;
  /** Addresses the site itself gave, by what is shown of them. They can hold a token, so they stay here. */
  #known = new Map();
  #hasBegun = false; #isEnded = false;
  /** The page was refused for want of the token. Set by the answer, looked at by #go. */
  #isRefused = false;
  #crashes = 0;
  #line = Promise.resolve();
  #ready;

  /**
   * `start`: the address the Arena gave, with the copy's token. `partition`: where the sites of one copy keep what they store,
   * which is gone when the copy is. `reader`: who looks. `electron` is only given by the tests.
   */
  constructor({ name, start, partition, reader = 'you', electron = () => require('electron') }) {
    this.name = name;
    this.reader = reader;
    /** Where it is, without the token. */
    this.path = '';
    this.isLoading = false;
    this.canGoBack = false;
    /** Something to know about the last thing that was tried, such as a link that leaves the world. */
    this.note = null;
    /** The copy behind it did not answer, most often because it has run out. */
    this.isOver = false;
    /** Hears when any of the five above changed. For the window that shows this page. */
    this.onChange = () => {};
    /** A page's own question: `({ site, kind, message }) => Promise<boolean>`. Only a window that shows this page to its owner
     *  sets it. Without it every question is answered no, so a page that is read for an assistant never waits for anybody. */
    this.question = null;

    this.#start = new URL(start);
    // the values in the first address that open the copy
    this.#secrets = [...this.#start.searchParams].filter(([, value]) => value);
    this.view = new (electron().WebContentsView)({
      webPreferences: { partition, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, autoplayPolicy: 'document-user-activation-required' },
    });
    const contents = this.view.webContents;
    this.#id = contents.id;
    sites.set(this.#id, this);
    guard(contents.session);
    backstage.hold(this.view, electron);
    contents.setAudioMuted(reader !== 'you');
    // No second window. What would open in one opens here, if it is a page of this site.
    contents.setWindowOpenHandler(({ url }) => {
      if (this.#isHome(parse(url))) this.#show(url);
      return { action: 'deny' };
    });
    for (const event of ['will-frame-navigate', 'will-redirect']) contents.on(event, details => this.#decide(details));
    contents.on('did-fail-load', (_event, code, _description, _address, isMainFrame) => { if (isMainFrame) this.#failed(code); });
    contents.on('render-process-gone', () => this.#crashed());
    // a page that asks whether to leave it is left: nothing was typed into it
    contents.on('will-prevent-unload', event => event.preventDefault());
    // A small app changes its address without loading a page.
    for (const event of ['did-start-loading', 'did-stop-loading', 'did-navigate', 'did-navigate-in-page']) contents.on(event, () => this.#look());
    this.#ready = this.#attach().catch(error => { if (!this.#isEnded) console.error('[mrgoose] a page of a world could not take its helper:', error?.message ?? error); });
  }

  /** Puts the helper into every page from now on, and takes the page's own questions. */
  async #attach() {
    const bug = this.view.webContents.debugger;
    bug.on('message', (_event, method, params) => { if (method === 'Page.javascriptDialogOpening') void this.#answer(params ?? {}); });
    bug.attach('1.3');
    await bug.sendCommand('Page.enable');
    await bug.sendCommand('Page.addScriptToEvaluateOnNewDocument', { source: helper(), worldName: WORLD });
  }

  async #answer({ type, message }) {
    let accept = type === 'beforeunload';
    if (!accept && this.question) {
      try { accept = (await this.question({ site: this.name, kind: String(type ?? ''), message: this.clean(String(message ?? '')) })) === true; } catch { accept = false; }
    }
    if (this.#isEnded || this.view.webContents.isDestroyed()) return;
    await this.view.webContents.debugger.sendCommand('Page.handleJavaScriptDialog', { accept }).catch(() => {});
  }

  #look() {
    if (this.#isEnded || this.view.webContents.isDestroyed()) return;
    const contents = this.view.webContents, address = contents.getURL();
    const now = { path: /^https?:/i.test(address) ? this.shown(address) : '', isLoading: contents.isLoading(), canGoBack: contents.navigationHistory.canGoBack() };
    if (now.path === this.path && now.isLoading === this.isLoading && now.canGoBack === this.canGoBack) return;
    Object.assign(this, now);
    this.onChange();
  }

  #say(note) {
    this.note = note;
    this.onChange();
  }

  #over() {
    if (this.isOver) return;
    this.isOver = true;
    if (!this.view.webContents.isDestroyed()) this.view.webContents.stop();
    this.onChange();
  }

  /** Its page is closed. A window that shows the page takes its view out itself. */
  end() {
    if (this.#isEnded) return;
    this.#isEnded = true;
    this.onChange = () => {};
    this.question = null;
    sites.delete(this.#id);
    backstage.drop(this.view);
    const contents = this.view.webContents;
    if (contents.isDestroyed()) return;
    try { if (contents.debugger.isAttached()) contents.debugger.detach(); } catch { /* it goes with the page */ }
    contents.close({ waitForBeforeUnload: false });
  }

  // ── Addresses ──

  #isSecret(name, value) {
    return TELLING.test(name) || this.#secrets.some(([, secret]) => secret === value && secret.length >= 6);
  }

  /** The path and what else belongs to the place, never what opens the copy. */
  shown(address) {
    const url = parse(address);
    if (!url) return '/';
    const left = new URLSearchParams([...url.searchParams].filter(([name, value]) => !this.#isSecret(name, value))).toString();
    // the other fragments are places on the same page
    const place = /^#[/!]/.test(url.hash) ? url.hash : '';
    return this.clean((url.pathname || '/') + (left ? `?${left}` : '') + place);
  }

  /** A text without the token, should the page itself print it, and without any address that has one. */
  clean(text) {
    let cleaned = String(text ?? '');
    for (const [, secret] of this.#secrets) if (secret.length >= 6) cleaned = cleaned.split(secret).join('…');
    return cleaned.replace(/([?&#][\w.-]*(?:token|secret|signature|jwt)=)[^&\s"'<>]+/gi, '$1…');
  }

  #isHome(url) { return !!url && url.protocol === this.#start.protocol && url.host === this.#start.host; }

  #address(asked) {
    const known = this.#known.get(asked);
    if (known) return known;
    let url = null;
    try { url = new URL(asked, this.#start); } catch { /* said below */ }
    if (!this.#isHome(url)) throw fail(`${this.clean(asked)} is not on ${this.name}. Use a path on this site, such as /, or one that a page of it links to.`);
    return this.shown(url.href) === this.shown(this.#start.href) ? this.#start.href : url.href;
  }

  // ── Moving ──

  /** One thing at a time. Two at once would take the page away from under each other. */
  #inLine(work) {
    const mine = this.#line.then(work);
    this.#line = mine.then(() => {}, () => {});
    return mine;
  }

  #show(address) {
    if (this.#isEnded || this.view.webContents.isDestroyed()) return;
    void this.view.webContents.loadURL(address).catch(() => { /* what came of it is told by the page's own events */ });
  }

  /** Shows the first page, once. */
  begin() {
    if (this.#hasBegun) return;
    this.#hasBegun = true;
    this.#show(this.#start.href);
  }
  home() {
    this.#hasBegun = true;
    this.note = null;
    this.#show(this.#start.href);
  }
  back() {
    this.note = null;
    if (this.#isEnded || this.view.webContents.isDestroyed()) return;
    const history = this.view.webContents.navigationHistory;
    if (history.canGoBack()) history.goBack();
  }
  reload() {
    this.note = null;
    if (!this.#isEnded && !this.view.webContents.isDestroyed()) this.view.webContents.reload();
  }

  /** The page that is showing, or another of this site, once it stands still. `withNumbers` puts [L1] and [B1] in the text. */
  read(asked, withNumbers = true) {
    return this.#inLine(async () => {
      if (typeof asked === 'string' && asked) await this.#go(this.#address(asked));
      else if (!this.#hasBegun) await this.#go(this.#start.href);
      return this.#readNow(withNumbers);
    });
  }

  /** Follows a link or presses a control by its number from the last reading, and reads what is there then. */
  press(ref) {
    return this.#inLine(async () => {
      this.note = null;
      const answer = await this.#ask('press', String(ref ?? '').toUpperCase().replace(/[^\p{L}\p{N}]/gu, ''));
      if (answer.problem) throw fail(this.clean(answer.problem));
      if (typeof answer.address === 'string' && parse(answer.address)) await this.#go(answer.address); else await this.#settle();
      if (this.note) throw fail(this.note);
      return this.#readNow(true);
    });
  }

  async #go(address) {
    this.#hasBegun = true;
    this.note = null;
    this.#isRefused = false;
    const url = parse(address);
    // asked of the page itself, so nothing on the way would stop it
    if (!this.#isHome(url)) { this.#say(LEAVES); throw fail(LEAVES); }
    this.#checkIsThere();
    await this.#ready;   // so that the helper and the answers to the page's questions are there before its first page
    this.#show(url.href);
    await this.#settle();
    // Some sites want the token with every address and not only with the first.
    if (this.#isRefused && url.href !== this.#start.href && this.#secrets.length) {
      const again = new URL(url.href);
      again.search = new URLSearchParams([...[...again.searchParams].filter(([name, value]) => !this.#isSecret(name, value)), ...this.#secrets]).toString();
      this.#isRefused = false;
      this.#show(again.href);
      await this.#settle();
    }
    if (this.#isRefused) throw fail(`${this.name} does not let a visitor open ${this.shown(url.href)}.`);
    if (this.note) throw fail(this.note);
  }

  /** Until nothing has loaded and the address has stayed the same for a moment. */
  async #settle() {
    const contents = this.view.webContents;
    let last = contents.isDestroyed() ? '' : contents.getURL(), quiet = 0;
    await pause(60);   // a load begins a little after it is asked for
    for (let round = 0; round < 300; round += 1) {   // half a minute
      this.#checkIsThere();
      const now = contents.getURL(), isStill = !contents.isLoading() && now === last;
      quiet = isStill ? quiet + 1 : 0;
      last = now;
      if (quiet >= 4) return;
      await pause(100);
    }
  }

  #checkIsThere() { if (this.#isEnded || this.isOver || this.view.webContents.isDestroyed()) throw gone(this.name); }

  // ── Reading ──

  /** A site draws itself after it has loaded, so this waits until the text is there and stays the same. */
  async #readNow(withNumbers) {
    let last = null, failure = null, isSame = false;
    const end = Date.now() + 12000;
    while (!isSame && Date.now() < end) {
      this.#checkIsThere();
      try {
        const now = await this.#ask('read', withNumbers === true);
        isSame = !now.isLoading && now.text === last?.text && now.address === last?.address;
        last = now;
      } catch (error) { failure = error; }   // it was going to another page just then
      if (!isSame) await pause(350);
    }
    if (!last) throw failure ?? fail(`${this.name} did not answer.`);
    // What Chrome shows in place of a page that did not come is not the site's, so such a page has no text.
    if (/^chrome-error:/i.test(last.address)) return { title: '', path: this.path, text: '', links: [], controls: [] };
    const links = [];
    for (const link of last.links) {
      const url = parse(link.address);
      if (!url) continue;
      const shown = this.shown(url.href);
      this.#known.set(shown, url.href);
      links.push({ ref: link.ref, label: this.clean(link.label), path: shown });
    }
    return {
      title: this.clean(last.title), path: parse(last.address) ? this.shown(last.address) : this.path, text: this.clean(last.text), links,
      controls: last.controls.map(control => ({ ref: control.ref, label: this.clean(control.label), isPlace: control.isPlace === true })),
    };
  }

  async #ask(name, value) {
    try {
      const said = await within(this.#evaluate(name, value), 15000);
      if (typeof said !== 'string') throw new Error('no answer');
      return JSON.parse(said);
    } catch {
      // The browser's own words can hold an address.
      throw fail(`${this.name} did not answer. Try again, or open its first page.`);
    }
  }

  /** One call to the helper, in its own script world. The page can neither see nor change what is there. */
  async #evaluate(name, value) {
    await this.#ready;
    const bug = this.view.webContents.debugger;
    const { frameTree } = await bug.sendCommand('Page.getFrameTree');
    // the same world each time: Chrome keeps one for each name in a page
    const { executionContextId } = await bug.sendCommand('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: WORLD });
    const call = async (declaration, values) => {
      const { result, exceptionDetails } = await bug.sendCommand('Runtime.callFunctionOn', {
        functionDeclaration: declaration, executionContextId, arguments: values.map(one => ({ value: one })), awaitPromise: true, returnByValue: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    const said = await call(CALL, [name, value]);
    if (said !== null) return said;
    // a page that was there before the helper could be put in
    await call(`() => { ${helper()}\n }`, []);
    return call(CALL, [name, value]);
  }

  // ── What a browser is asked ──

  /** Only its own pages. Frames inside a page may also be written into it. */
  #decide(details) {
    const url = parse(details.url);
    if (!details.isMainFrame) {
      if (!(this.#isHome(url) || FRAME_SCHEMES.has(url?.protocol))) details.preventDefault();
      return;
    }
    if (this.#isHome(url) || url?.href === 'about:blank') return;
    details.preventDefault();
    this.#say(LEAVES);
  }

  /** For the copy's store: a frame inside a page that would show another host. */
  isForeignFrame({ resourceType, url: address }) {
    if (resourceType !== 'subFrame') return false;
    const url = parse(address);
    return !(this.#isHome(url) || FRAME_SCHEMES.has(url?.protocol));
  }

  /** For the copy's store: the answer to a page of this site, before it is shown. True when it is not to be shown. */
  heard({ resourceType, statusCode, url: address, responseHeaders }) {
    if (resourceType !== 'mainFrame') return false;
    if (GONE_CODES.has(statusCode) || (statusCode >= 400 && this.shown(address) === this.shown(this.#start.href))) { this.#over(); return true; }
    if (statusCode === 401 || statusCode === 403) this.#isRefused = true;
    const disposition = Object.entries(responseHeaders ?? {}).find(([header]) => header.toLowerCase() === 'content-disposition')?.[1]?.[0] ?? '';
    if (String(disposition).trim().toLowerCase().startsWith('attachment')) { this.#say(IS_FILE); return true; }
    return false;
  }

  /** For the copy's store: the site gave a file to save. */
  refuseFile() { this.#say(IS_FILE); }

  #failed(code) {
    if (this.#isEnded || NOT_A_FAILURE.has(code)) return;
    if (code === NOT_CONNECTED) this.#say(OFFLINE); else this.#over();
  }

  /** A page that stopped working is loaded again, but not for ever. */
  #crashed() {
    if (this.#isEnded || this.view.webContents.isDestroyed()) return;
    this.#crashes += 1;
    if (this.#crashes > 3) this.#over(); else this.view.webContents.reload();
  }
}

module.exports = { WorldSite, gone };
