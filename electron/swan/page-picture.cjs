'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The live picture of an Arena page beside the Swan panel, and the operator's hand on it: `picture` and `input` of
 *          window.mrgooseSwan. Chrome makes the frames (Page.startScreencast); each is asked for with a short look that holds
 *          Chrome's turn only while it lasts, so a chat that wants Chrome gets it between two frames, and the picture rests
 *          while the chat works. When Chrome gives no frames, there is only a still picture and no input.
 *          How fast this is in the shared Chrome is not known yet.
 * SRP/DRY check: Pass - no other code pictures the shared Chrome. What may be passed on is decided in input-guard.cjs.
 */
const { fail } = require('./problem.cjs');
const { passOn } = require('./input-guard.cjs');

const QUALITY = 75, MOST_PIXELS = 3840;
const REST = 500;          // while a chat has Chrome, and after a look that failed
const MOST_FAILURES = 10;
const INPUT_PATIENCE = 3000;

// These run beside the pages: page-driver.cjs sends them as text, so they use only `swan` and their input.
const END = async swan => {
  const old = swan.picture;
  swan.picture = null;
  if (!old) return;
  old.tab.cdp?.off('Page.screencastFrame', old.take);
  await old.tab.cdp?.send('Page.stopScreencast').catch(() => {});
};
const START = async (swan, { pageId, width, height, quality, fit }) => {
  const tab = swan.need(pageId);
  await swan.attach(tab);
  // The page takes the shape of the place its picture is shown in, so it fills it. Chrome's window keeps its own size: Windows lets none be taller than the screen.
  tab.fit = { ...fit, deviceScaleFactor: 0, mobile: false };
  tab.isBare = false;
  await tab.cdp.send('Emulation.setDeviceMetricsOverride', tab.fit);
  const mine = { tab, load: tab.load, latest: null, unread: [], wake: null, show: { format: 'jpeg', quality, maxWidth: width, maxHeight: height, everyNthFrame: 1 } };
  mine.take = ({ data, sessionId }) => { mine.latest = { data, at: new Date().toISOString() }; mine.unread.push(sessionId); mine.wake?.(); };
  mine.next = async (ms) => {
    if (!mine.latest) await Promise.race([new Promise((resolve) => { mine.wake = resolve; }), new Promise((resolve) => { setTimeout(resolve, ms); })]);
    mine.wake = null;
    return !!mine.latest;
  };
  swan.picture = mine;
  tab.cdp.on('Page.screencastFrame', mine.take);
  await tab.cdp.send('Page.startScreencast', mine.show);
  if (await mine.next(1500)) return { isLive: true };
  // Chrome may draw only the tab that is in front of its window
  await tab.page.bringToFront();
  return { isLive: await mine.next(1500) };
};
const NEXT = async (swan, { pageId, isBack }) => {
  const mine = swan.picture, tab = swan.need(pageId);
  if (mine?.tab !== tab) throw swan.trouble('The picture of this page has ended.');
  if (isBack && tab.isBare) {
    // the operator is back in the app after Bring Forward
    tab.isBare = false;
    await tab.cdp.send('Emulation.setDeviceMetricsOverride', tab.fit);
  }
  if (mine.load !== tab.load) {
    mine.load = tab.load;
    // a new page can come with a new drawing process, and Chrome does not start twice without a stop
    await tab.cdp.send('Page.stopScreencast').catch(() => {});
    await tab.cdp.send('Page.startScreencast', mine.show);
  }
  if (!await mine.next(400)) return null;
  const { data, at } = mine.latest, read = mine.unread;
  mine.latest = null;
  mine.unread = [];
  // Chrome draws the next one only when this one is taken, so they never pile up
  for (const sessionId of read) await tab.cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  const [width, height] = await swan.evaluate(tab, '() => [innerWidth, innerHeight]', [], 2000);
  return { data, at, width, height };
};
const STILL = async (swan, { pageId, quality }) => {
  const tab = swan.need(pageId);
  await swan.attach(tab);
  // asked of Chrome itself: Playwright's own way can put back another page size
  const { data } = await swan.within(tab.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality }), 8000);
  const [width, height] = await swan.evaluate(tab, '() => [innerWidth, innerHeight]', [], 2000);
  return { data, at: new Date().toISOString(), width, height };
};

const frameOf = (tabId, { data, width, height, at }) => ({ tabId, jpeg: new Uint8Array(Buffer.from(data, 'base64')), width, height, at });
/** The page's size for a place of this size: the same shape, wide enough for the Arena's layout, but not so tall that its words get tiny. */
const LEAST_WIDTH = 1024, MOST_HEIGHT = 1400;
const fitOf = (width, height) => {
  const wide = Math.max(width, Math.min(LEAST_WIDTH, MOST_HEIGHT * width / height));
  return { width: Math.round(wide), height: Math.round(wide * height / width) };
};
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

class PagePicture {
  /** `isInApp()`: whether the operator is at the app's own window. */
  constructor(bridge, onFrame, isInApp = () => true) {
    this.bridge = bridge;
    this.isInApp = isInApp;
    this.onFrame = onFrame;
    this.now = null;   // { tabId, isLive }
  }

  async start({ tabId, width, height, scale } = {}) {
    const isSize = value => Number.isFinite(value) && value >= 1 && value <= 20000;
    if (!isSize(width) || !isSize(height) || !(scale > 0 && scale <= 8)) throw fail('The app gave no size for the picture.');
    const { pageId } = this.bridge.need(tabId), mine = { tabId, isLive: false };
    this.now = mine;   // the one before ends here
    const most = value => Math.max(1, Math.min(MOST_PIXELS, Math.round(value * scale)));
    const { isLive } = await this.bridge.hold.share(async () => {
      await this.bridge.driver.run(END);
      const started = await this.bridge.driver.run(START, { pageId, width: most(width), height: most(height), quality: QUALITY, fit: fitOf(width, height) });
      if (!started.isLive || this.now !== mine) await this.bridge.driver.run(END);
      return started;
    });
    if (this.now !== mine) throw fail('Another picture was asked for meanwhile.', 'cancelled');
    mine.isLive = isLive;
    if (isLive) void this.pump(mine);
    return { mode: isLive ? 'live' : 'still' };
  }

  async pump(mine) {
    for (let failures = 0; this.now === mine && failures < MOST_FAILURES;) {
      try {
        const { pageId } = this.bridge.need(mine.tabId);
        const frame = await this.bridge.hold.share(() => this.bridge.driver.run(NEXT, { pageId, isBack: this.isInApp() }));
        failures = 0;
        if (frame && this.now === mine) this.onFrame(frameOf(mine.tabId, frame));
      } catch (error) {
        if (error.code === 'closed') break;
        if (error.code !== 'busy' && error.code !== 'reloaded') failures += 1;
        await pause(REST);
      }
    }
    if (this.now === mine) await this.stop();
  }

  /** Ends the frames. Chrome is told when it is free; until then it only holds back the next frame. */
  async stop() {
    const old = this.now;
    this.now = null;
    if (old?.isLive) try { await this.bridge.hold.share(() => this.bridge.driver.run(END)); } catch { /* the next start ends it */ }
    return { done: true };
  }

  async still({ tabId } = {}) {
    const { pageId } = this.bridge.need(tabId);
    return frameOf(tabId, await this.bridge.hold.share(() => this.bridge.driver.run(STILL, { pageId, quality: QUALITY })));
  }

  async pass({ tabId, events } = {}) {
    this.bridge.need(tabId);
    if (this.now?.tabId !== tabId || !this.now.isLive) throw fail('This picture does not move, so clicks on it are not passed on. Bring the page forward and click there.');
    return this.bridge.alone(() => passOn(this.bridge.driver, this.bridge.need(tabId).pageId, events), INPUT_PATIENCE);
  }
}

function registerPicture(context, bridge) {
  const picture = new PagePicture(bridge, frame => context.emit('picture', 'frame', frame), () => context.window()?.isFocused() === true);
  context.handle('picture', 'start', request => picture.start(request));
  context.handle('picture', 'stop', () => picture.stop());
  context.handle('picture', 'still', request => picture.still(request));
  context.handle('input', 'pass', request => picture.pass(request));
  context.whenOff(() => { void picture.stop(); });
}

module.exports = { registerPicture, PagePicture, fitOf };
