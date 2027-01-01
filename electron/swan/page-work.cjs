'use strict';
/*
 * Author: Claude Opus 5.6; Claude Mythos 5.2 (a press can be given more time, 31-Dec-2026)
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: One call's hold on one Arena page. Every step it makes checks first that the tab is still on the call's challenge,
 *          scenario and load, and checks again afterwards. A step is a question to arena-page.js, or a question whose answer
 *          says where to click, followed at once by one real click there. Between steps the call can be stopped.
 * SRP/DRY check: Pass - the pages are page-driver.cjs, what a call is made of is page-calls.cjs, page-menus.cjs and page-sites.cjs.
 */
const { fail } = require('./problem.cjs');

// These run beside the pages: page-driver.cjs sends them as text, so they use only `swan` and their input.
const LOOK = async (swan, { pin }) => ({ load: (await swan.check(pin)).load });
const ASK = async (swan, { pin, after, name, values, ms }) => {
  const tab = await swan.check(pin);
  const answer = await swan.ask(tab, name, values, { ms });
  await swan.check(after);
  return answer;
};
const PRESS = async (swan, { pin, name, values, ms }) => {
  const tab = await swan.check(pin);
  const answer = await swan.ask(tab, name, values, { ms });
  if (answer.problem || !answer.at) return { ...answer, hit: false };
  await swan.check(pin);   // aiming takes a moment
  return { ...answer, hit: await swan.press(tab, answer.at) };
};
// Text too long for one message comes in pieces, which stay with the tab until they are used.
const PIECE = async (swan, { pin, text, isFirst }) => {
  const tab = await swan.check(pin);
  tab.pieces = isFirst ? [text] : [...tab.pieces, text];
};
const ASK_WITH_PIECES = async (swan, { pin, name, before, behind }) => {
  const tab = await swan.check(pin), whole = tab.pieces.join('');
  tab.pieces = null;
  return swan.ask(tab, name, [...before, whole, ...behind], { ms: 45000 });
};
const PIECE_SIZE = 2_000_000;

/** What a sentence of the helper means to a screen. */
const codeOf = sentence => (/asked to slow down/.test(sentence) ? 'slow' : /^Sign in to the Arena/.test(sentence) ? 'signed-out' : undefined);

class PageWork {
  /** `pin`: { pageId, slug, scenarioId? }. `goesTo`: the call changes the scenario itself. `job`: { stopped }. */
  constructor({ driver, pin, goesTo = false, job, say = () => {} }) {
    this.driver = driver;
    this.pin = goesTo ? { ...pin, scenarioId: undefined } : pin;
    this.job = job;
    this.say = say;
  }

  /** From here on a page that is loaded again ends the call. */
  async begin() {
    this.checkStopped();
    this.pin = { ...this.pin, ...await this.driver.run(LOOK, { pin: this.pin }) };
  }

  checkStopped() { if (this.job.stopped) throw fail('That was stopped.', 'cancelled'); }

  /** The helper's answer as it is, with its `problem` if it has one. */
  ask(name, values = [], ms = 20000) {
    this.checkStopped();
    return this.driver.run(ASK, { pin: this.pin, after: this.pin, name, values, ms });
  }

  /** The helper's answer. Its problem is thrown. */
  async get(name, values, ms) {
    const answer = await this.ask(name, values, ms);
    if (answer.problem) throw fail(answer.problem, codeOf(answer.problem));
    return answer;
  }

  /** Asks where to click and clicks there once. `hit` says whether it landed; there is no `at` when there was nothing to click.
   *  `ms`: how long the helper may take to aim, for one that first puts something of the page's away. */
  press(name, values = [], ms = 20000) {
    this.checkStopped();
    return this.driver.run(PRESS, { pin: this.pin, name, values, ms });
  }

  /** For cleaning up: also after a stop, and nothing that goes wrong here matters. */
  async tidy(name) {
    try { await this.driver.run(ASK, { pin: this.pin, after: this.pin, name, values: [], ms: 8000 }); } catch { /* the page is not ours any more */ }
  }

  /** The helper's answer to a call with one very long text among its values. */
  async getLong(name, before, text, behind) {
    for (let at = 0; at < text.length; at += PIECE_SIZE) {
      this.checkStopped();
      await this.driver.run(PIECE, { pin: this.pin, text: text.slice(at, at + PIECE_SIZE), isFirst: at === 0 });
    }
    const answer = await this.driver.run(ASK_WITH_PIECES, { pin: this.pin, name, before, behind });
    if (answer.problem) throw fail(answer.problem, codeOf(answer.problem));
    return answer;
  }

  async pause(ms) {
    await new Promise(resolve => setTimeout(resolve, ms));
    this.checkStopped();
  }
}

module.exports = { PageWork, codeOf };
