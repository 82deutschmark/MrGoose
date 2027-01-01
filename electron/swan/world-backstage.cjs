'use strict';
/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Where the pages of a world's sites stand while no window shows them: one window of the app that is never shown,
 *          1280 x 900, so a page has a size to lay itself out in and goes on working. The page of a site that a window wants
 *          to show is taken from here with drop() and put into that window; hold() takes it back. The window goes with the
 *          last page, so it never keeps the app from closing. Ported from the Mac's Backstage.swift.
 * SRP/DRY check: Pass - only where a page stands. The pages are world-site.cjs. MrGoose's own EnvironmentService makes a
 *          hidden window for each site, which cannot be moved into another window.
 */

const SIZE = { width: 1280, height: 900 };
let stage = null;

/** Puts a page's view here, at the size a site is read in. `electron` is only given by the tests. */
function hold(view, electron = () => require('electron')) {
  if (!stage || stage.isDestroyed()) stage = new (electron().BaseWindow)({ ...SIZE, show: false, skipTaskbar: true, title: 'MrGoose' });
  stage.contentView.addChildView(view);
  view.setBounds({ x: 0, y: 0, ...SIZE });
}

/** Takes a view away, if it still stands here. The window goes with the last one. */
function drop(view) {
  if (!stage || stage.isDestroyed()) { stage = null; return; }
  if (stage.contentView.children.includes(view)) stage.contentView.removeChildView(view);
  if (!stage.contentView.children.length) { stage.destroy(); stage = null; }
}

module.exports = { hold, drop, SIZE };
