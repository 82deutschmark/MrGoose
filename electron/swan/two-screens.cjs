'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Where the two windows of the Swan Singer layout start. With two screens or more the Arena's Chrome fills the widest
 *          one and the app gets another. With one screen Chrome starts off the screen and the app shows its page as a picture.
 *          Either way Chrome is told to keep a page that is not in front at full speed (31-Dec-2026).
 *          Used by main.js for both windows; sizes are Electron's display sizes, which Chrome takes the same way.
 * SRP/DRY check: Pass - places only. Bringing Chrome forward is PlaywrightBridge.raiseWindow.
 */
/** A page that is hidden or behind another window goes on working at full speed, so a send does not wait on a slowed timer (31-Dec-2026). */
const AWAKE = ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];
const HIDDEN = ['--window-position=-20000,-20000', '--window-size=1440,960', '--hide-crash-restore-bubble', ...AWAKE];

/** `displays` as in Electron's screen.getAllDisplays(). Null when there is one screen. */
function placesOn(displays, primaryId) {
  if (displays.length < 2) return null;
  const chrome = displays.reduce((widest, one) => (one.workArea.width > widest.workArea.width ? one : widest));
  const others = displays.filter(one => one !== chrome);
  return { chrome: chrome.workArea, app: (others.find(one => one.id === primaryId) ?? others[0]).workArea };
}

/** What Chrome is started with. */
function chromeArgs(places) {
  if (!places) return HIDDEN;
  const { x, y, width, height } = places.chrome;
  return [`--window-position=${x},${y}`, `--window-size=${width},${height}`, '--hide-crash-restore-bubble', ...AWAKE];
}

/** The app's window in the middle of its screen, no larger than that. */
function appBounds(places, size) {
  if (!places) return size;
  const { app } = places, width = Math.min(size.width, app.width), height = Math.min(size.height, app.height);
  return { x: Math.round(app.x + (app.width - width) / 2), y: Math.round(app.y + (app.height - height) / 2), width, height };
}

module.exports = { placesOn, chromeArgs, appBounds };
