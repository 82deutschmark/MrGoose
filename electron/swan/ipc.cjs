'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The main-process side of window.mrgooseSwan. Registers the swan:* calls, answers only the main window's main
 *          frame and, but for the layout choice, only while the Swan layout is on. Gives each part its context, tells the
 *          parts when the layout goes off, and lets the page and the parts finish saving before the app quits.
 * SRP/DRY check: Pass - no part's own work is here. electron/main.js calls it at three places: start, window, quit.
 */
const path = require('node:path');
const { toProblem } = require('./problem.cjs');
const { LayoutChoice } = require('./layout.cjs');
const { Files } = require('./documents.cjs');

const FLUSH_LIMIT = 2000;    // for the page
const WRITE_LIMIT = 10000;   // for the disk: a drive that is gone must not keep the app open

/**
 * Each part exports register(context). It is loaded by its own line, so that one that cannot start takes no other with it.
 * Docs: swan-layout-contracts.md, section 3, points 9 and 10.
 */
const swanParts = () => [
  () => require('./documents.cjs'),
  () => require('./swan-bridge.cjs'),
  () => require('./send.cjs'),
  () => require('./models.cjs'),
  () => require('./pictures.cjs'),
  () => require('./compare-window.cjs'),
  () => require('./assistant.cjs'),
  () => require('./forms.cjs'),
  () => require('./steps.cjs'),
  () => require('./world.cjs'),
];

/** Resolves when `work` is done or the time is over, whichever is first. */
function within(limit, work) {
  let timer;
  return Promise.race([work, new Promise(resolve => { timer = setTimeout(resolve, limit); })]).finally(() => clearTimeout(timer));
}

/**
 * `folder`: {data}/swan. `window()`: the main window or null. `quit()`: asks the app to quit again once all is saved.
 * `pinned(challenge, run)`: runs `run` with every Arena read and write held to that challenge.
 */
function startSwan({ ipcMain, dialog, shell, folder, window: mainWindow, quit, claude, playwright, turns, pinned, parts = swanParts }) {
  const layout = new LayoutChoice(folder);
  const offListeners = new Set(), quitListeners = new Set([() => layout.idle()]), sessions = new WeakSet();
  let used = layout.isOn;      // on at any time since the app started; otherwise quitting is not touched at all
  let settling = null, settled = false, asked = false;

  const window = () => { const found = mainWindow(); return found && !found.isDestroyed() ? found : null; };
  const isMain = event => { const contents = window()?.webContents; return !!contents && event.sender === contents && event.senderFrame === contents.mainFrame; };

  function answer(part, name, action, { always = false } = {}) {
    const channel = `swan:${part}:${name}`;
    ipcMain.handle(channel, async (event, ...args) => {
      if (!isMain(event)) return { problem: 'Only the main window of MrGoose may ask that.' };
      if (!always && !layout.isOn) return { problem: 'The Swan Singer layout is off.', code: 'off' };
      try { return await action(...args); } catch (error) { return toProblem(error, channel); }
    });
  }
  const tell = (part, event, value) => window()?.webContents.send(`swan:${part}:${event}`, value);
  const wentOff = () => { for (const listener of [...offListeners]) try { listener(); } catch (error) { console.error('[mrgoose] swan:', error); } };

  answer('layout', 'get', () => ({ swan: layout.isOn }), { always: true });
  answer('layout', 'set', async choice => {
    const was = layout.isOn;
    // the window loads again after this, and nobody would end the turn of an answer of the standard layout that is under way
    if (!was && choice?.swan === true && turns.turns.size) return { problem: 'A chat or the Cockpit is still answering. Wait for it or stop it, then change the layout. If none is, start MrGoose again first.' };
    used = true;
    const now = await layout.set(choice);
    if (was && !now.swan) wentOff();
    return now;
  }, { always: true });

  const files = new Files({ dialog, shell, folder, window });
  const context = {
    handle: (part, name, action) => answer(part, name, action),
    emit: (part, event, value) => { if (layout.isOn) tell(part, event, value); },
    folder, window, claude, playwright, turns, pinned, files,
    whenOff: listener => { offListeners.add(listener); return () => offListeners.delete(listener); },
    /** The app waits for the promise before it quits. */
    beforeQuit: listener => { quitListeners.add(listener); return () => quitListeners.delete(listener); },
    saveText: (request, owner) => files.saveText(request, owner),
  };
  // a part that cannot start leaves its calls unanswered (the preload says so) and never takes the standard layout down
  for (const load of parts()) {
    try { load().register(context); }
    catch (error) { console.error('[mrgoose] a part of the Swan layout did not start:', error); }
  }

  /** Asks the page to save, and waits. Over at once when the page is gone. */
  async function flushPage() {
    const target = window();
    if (!target || !layout.isOn || target.webContents.isCrashed()) return;
    let stop;
    const flushed = new Promise(resolve => {
      const done = event => { if (isMain(event)) resolve(); };
      ipcMain.on('swan:closing:flushed', done);
      target.once('closed', resolve);
      target.webContents.once('render-process-gone', resolve);
      stop = () => ipcMain.removeListener('swan:closing:flushed', done);
    });
    tell('closing', 'flush');
    await within(FLUSH_LIMIT, flushed);
    stop();
  }

  return {
    /** Before the window loads: gives it the second preload, and tells the parts when its page goes away. */
    attach(target) {
      const contents = target.webContents;
      if (!sessions.has(contents.session)) {
        contents.session.registerPreloadScript({ type: 'frame', filePath: path.join(__dirname, 'preload.js') });
        sessions.add(contents.session);
      }
      let hasPage = false;
      contents.on('did-start-navigation', details => {
        if (!details.isMainFrame || details.isSameDocument) return;
        if (hasPage) wentOff();
        hasPage = true;
      });
      contents.on('render-process-gone', wentOff);
      target.on('closed', wentOff);
    },
    /** Lets the page save and waits for the writes under way. Runs once; never rejects. */
    settle() {
      settling ||= (async () => {
        try {
          if (!used) return;
          await flushPage();
          await within(WRITE_LIMIT, Promise.allSettled([...quitListeners].map(async listener => listener())));
        } catch (error) { console.error('[mrgoose] saving before the end failed:', error); }
        finally { settled = true; }
      })();
      return settling;
    },
    /** For a `close` or `before-quit` event: true when it was held back. The app is then asked to quit again by itself. */
    holdsQuit(event) {
      if (settled || !used) return false;
      event.preventDefault();
      if (!asked) { asked = true; void this.settle().then(quit); }
      return true;
    },
  };
}

module.exports = { startSwan };
