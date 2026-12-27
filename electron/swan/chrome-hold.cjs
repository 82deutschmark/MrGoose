'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The Swan layout's place in the line for the one shared Chrome. Work that changes a page runs one piece at a time;
 *          looks for the live picture may run beside it. While any of it runs, the layout holds the turn of the existing
 *          ChromeTurns, so no chat works in Chrome meanwhile. When a chat has the turn, or waits for it, the work is refused
 *          at once with `busy` and is not tried again by itself.
 * SRP/DRY check: Pass - the lock is electron/chrome-lock.cjs. Its run() waits in line, which a button here must not.
 */
const { fail } = require('./problem.cjs');

const BUSY = 'A chat is working in the browser right now.';
const OWN = 'The app is still working on the page. Try again when it is done.';

class ChromeHold {
  constructor({ turns, playwright }) {
    this.turns = turns;
    this.playwright = playwright;
    this.id = null;          // who we are in the lock, while we hold it
    this.users = 0;
    this.letGo = null;
    this.over = null;        // our last turn, while it is being handed back
    this.line = Promise.resolve();
  }

  /** Somebody else has Chrome, or waits for it. */
  get isTaken() {
    const { holder, queue } = this.turns.lock;
    return !!this.playwright.scanning || (!!holder && holder.id !== this.id) || queue.length > 0;
  }

  /** Runs `work` while the layout holds Chrome, beside other work of the layout. */
  async share(work) {
    while (this.over) await this.over;
    if (this.isTaken) throw fail(BUSY, 'busy');
    this.users += 1;
    if (!this.letGo) this.take();
    try { return await work(); } finally {
      this.users -= 1;
      if (!this.users) this.give();
    }
  }

  take() {
    const until = new Promise(resolve => { this.letGo = resolve; });
    this.turn = this.turns.run(null, { label: 'Swan Singer' }, () => until);
    this.id = this.turns.lock.holder.id;   // free a moment ago, so it was given at once
  }

  give() {
    const { letGo } = this;
    this.letGo = null;
    this.over = this.turn.then(() => { this.over = null; this.id = null; });
    letGo();
  }

  /** Runs `work` alone, after whatever the layout is doing. Gives up with `busy` when it could not begin within `patience`. */
  async alone(work, patience = Infinity) {
    let begun = false, givenUp = false, timer;
    const mine = this.line.then(() => {
      if (givenUp) return undefined;
      begun = true;
      return this.share(work);
    });
    this.line = mine.then(() => {}, () => {});
    if (patience === Infinity) return mine;
    const limit = new Promise((_, reject) => {
      timer = setTimeout(() => {
        if (begun) return;
        givenUp = true;
        reject(fail(OWN, 'busy'));
      }, patience);
    });
    try { return await Promise.race([mine, limit]); } finally { clearTimeout(timer); }
  }
}

module.exports = { ChromeHold };
