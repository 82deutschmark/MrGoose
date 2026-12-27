'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Compare window: opens it or brings it forward with two attempts in it, saves the evidence file and shows it in its
 *          folder. The window has a session of its own, no backend token, and can go nowhere else. It closes with the main
 *          window and when the layout goes off; closing it closes nothing else. Answers CompareBridge and CompareWindowApi.
 * SRP/DRY check: Pass - what differs is worked out in the window itself (client/src/app/swan/compare/). Saving is Files in
 *          documents.cjs. The Arena's and the source window belong to the standard layout.
 */
const path = require('node:path');
const { fail, toProblem } = require('./problem.cjs');

const NOT_STARTED = 'The Compare window could not start. Try it again, and start MrGoose again if this stays.';
const STATES = new Set(['working', 'pair', 'failed']);

class CompareWindow {
  #electron; #main; #saveText;
  #window = null; #opening = null; #content = { state: 'working' };
  /** Files written from this window, which may be shown in their folder. */
  #saved = new Set();

  constructor({ electron, main, saveText }) { this.#electron = electron; this.#main = main; this.#saveText = saveText; }

  #isOpen() { return this.#window !== null && !this.#window.isDestroyed(); }
  isFrom(event) { return this.#isOpen() && event.sender === this.#window.webContents && event.senderFrame === this.#window.webContents.mainFrame; }

  async show(content) {
    if (!STATES.has(content?.state)) throw fail('It was not clear what to compare.');
    this.#content = content;
    if (!this.#isOpen()) this.#opening = this.#open().finally(() => { this.#opening = null; });
    // while it loads the page takes the content by itself
    if (this.#opening) await this.#opening;
    if (!this.#isOpen()) throw fail(NOT_STARTED);
    this.#window.webContents.send('swan-compare:content', this.#content);
    if (this.#window.isMinimized()) this.#window.restore();
    this.#window.show();
    this.#window.focus();
    return { done: true };
  }

  async #open() {
    const address = this.#main()?.webContents.getURL();
    if (!address) throw fail(NOT_STARTED);
    const window = new (this.#electron().BrowserWindow)({
      width: 1000, height: 720, minWidth: 420, minHeight: 320, show: false, title: 'Compare', backgroundColor: '#F3F5F6', autoHideMenuBar: true,
      icon: path.join(__dirname, '..', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
      webPreferences: { preload: path.join(__dirname, 'compare-preload.js'), partition: 'mrgoose-compare', contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    this.#window = window;
    window.on('closed', () => { if (this.#window === window) this.#window = null; });
    window.on('page-title-updated', event => event.preventDefault());   // index.html names the app
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', event => event.preventDefault());
    window.webContents.session.setPermissionRequestHandler((_contents, permission, answer) => answer(permission === 'clipboard-sanitized-write'));
    // an empty window says nothing, so one whose page is gone closes; the next comparison opens a new one
    window.webContents.on('render-process-gone', () => this.close());
    try { await window.loadURL(address); }
    catch (error) {
      console.error('[mrgoose] the Compare window did not load:', error);
      if (!window.isDestroyed()) window.destroy();
      throw fail(NOT_STARTED);
    }
  }

  close() { if (this.#isOpen()) this.#window.destroy(); this.#window = null; this.#saved.clear(); }

  take() { return this.#content; }

  async saveEvidence({ name, text } = {}) {
    const answer = await this.#saveText({ title: 'Save Evidence', name, text, kinds: [{ name: 'Markdown', extensions: ['md'] }] }, this.#window);
    if (answer.path) this.#saved.add(answer.path);
    return answer;
  }

  showInFolder(file) {
    if (!this.#saved.has(file)) throw fail('That file was not saved here, so it is not shown.');
    this.#electron().shell.showItemInFolder(file);
    return { done: true };
  }
}

/** `electron` is only given by the tests. */
function register({ handle, window, whenOff, beforeQuit, saveText }, electron = () => require('electron')) {
  const compare = new CompareWindow({ electron, main: window, saveText });
  let isAnswering = false;
  handle('compare', 'show', content => {
    if (!isAnswering) { isAnswering = true; answer(); }
    return compare.show(content);
  });
  /** The window's own few calls, for its main frame alone. */
  function answer() {
    for (const name of ['take', 'saveEvidence', 'showInFolder']) {
      electron().ipcMain.handle(`swan-compare:${name}`, async (event, ...args) => {
        if (!compare.isFrom(event)) return { problem: 'Only the Compare window may ask that.' };
        try { return await compare[name](...args); } catch (error) { return toProblem(error, `swan-compare:${name}`); }
      });
    }
  }
  whenOff(() => compare.close());
  beforeQuit(() => compare.close());
}

module.exports = { register, CompareWindow };
