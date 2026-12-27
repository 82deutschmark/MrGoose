'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Presses the Arena page's own Send, for the operator's press of the app's Send button and nothing else. The only
 *          code of MrGoose that does. It looks at the page once more, refuses when anything differs from what the operator was
 *          shown, clicks once with a real click behind the guard of arena-page.js, and waits up to 15 seconds for a run.
 *          Before the click everything that goes wrong is a problem and means "not sent". From the click on everything that
 *          goes wrong is `unclear`. It never clicks again by itself.
 *          No agent reaches this: it is a call of the main window alone (ipc.cjs), over no MCP tool.
 *          The order of the checks is that of Swan Singer's Sending.swift and ArenaPage.send. Copyright (c) 2026 Mark Barney,
 *          MIT License; see NOTICE.
 * SRP/DRY check: Pass - launch-guard.cjs keeps agents from sending and is not changed. Drafts and what the Arena would refuse
 *          are checked by the client before.
 */
const { fail } = require('./problem.cjs');
const { bridgeOf } = require('./swan-bridge.cjs');

const PATIENCE = 3000;   // a look at a tab may be under way; anything longer and the press is refused
const ID = /^[\w-]{8,100}$/;

/** Runs beside the page: page-driver.cjs sends it as text, so it uses only `swan` and its input. */
const PRESS_SEND = async (swan, { pin, boxes, models, site }) => {
  let at = null, cost = null;
  try {
    const tab = await swan.check(pin);
    const seen = await swan.ask(tab, 'glance');
    if (seen.running) throw swan.trouble('A run is still going in this tab, so nothing was sent.');
    if (seen.attempt) throw swan.trouble('The page shows an attempt and no form. Press New on the page first.');
    if (seen.site !== site) throw swan.trouble(`Nothing was sent. The page has ${seen.site ? `the custom site “${seen.site}”` : 'no custom site'}, and the app shows ${site ? `“${site}”` : 'none'}. Look at the page, then send.`);
    const set = await swan.ask(tab, 'modelsAre', [models]);
    if (set.open) throw swan.trouble('Nothing was sent. The page’s list of models is open. Press Set Up, then send.');
    if (!set.right) throw swan.trouble(`Nothing was sent. The page is set up for ${set.model ? `“${set.model}”` : 'no model'}, not for what the app shows. Pick the models under Write, press Set Up, then send.`);
    cost = seen.send?.cost ?? null;
    const aim = await swan.ask(tab, 'send', [pin.scenarioId, boxes, set.model, site], { sending: true });
    if (aim.problem) throw swan.trouble(aim.problem);
    if (!aim.at) throw swan.trouble('The click did not reach Send, so nothing was sent.');
    await swan.check(pin);
    at = new Date().toISOString();
    // From here on it may have been sent, so nothing that goes wrong may read as if it was not.
    await swan.press(tab, aim.at);
    const taken = await swan.ask(tab, 'sent', [], { sending: true, ms: 20000 });
    return { at, cost, isTaken: taken.set === true, said: taken.said ?? '' };
  } catch (error) {
    if (!at) throw error;
    return { at, cost, isTaken: false, said: '' };
  }
};

function checkedRequest(bridge, request) {
  const { pin, sendId, boxes, models, site, load } = request ?? {};
  const wrong = what => fail(`The app did not say ${what}, so nothing was sent.`);
  if (typeof sendId !== 'string' || !ID.test(sendId)) throw wrong('which press this is');
  if (!Number.isInteger(load) || load < 1) throw wrong('which page it had read');
  if (!Array.isArray(boxes) || !boxes.every(box => ['key', 'place', 'service', 'value'].every(name => typeof box?.[name] === 'string'))) throw wrong('what is in the form');
  if (!boxes.length) throw fail('The page shows no form, so nothing was sent.');
  if (new Set(boxes.map(box => box.key)).size !== boxes.length) throw wrong('what is in each box');
  if (!Array.isArray(models) || !models.every(name => typeof name === 'string' && name) || new Set(models).size !== models.length) throw wrong('which models this is for');
  if (site !== null && typeof site !== 'string') throw wrong('which custom site this is for');
  return { pin: bridge.checkedPin(pin, true), sendId, load, models, site, boxes: boxes.map(({ key, place, service, value }) => ({ key, place, service, value })) };
}

class Send {
  constructor(bridge) {
    this.bridge = bridge;
    this.seen = new Set();   // every press since the app started
  }

  async press(request) {
    const { pin, sendId, load, boxes, models, site } = checkedRequest(this.bridge, request);
    if (this.seen.has(sendId)) throw fail('This press of Send was already taken, so it was not done again. Look at Attempts.');
    this.seen.add(sendId);
    return this.bridge.onPage(pin, async pagePin => {
      try {
        const { at, cost, isTaken, said } = await this.bridge.driver.run(PRESS_SEND, { pin: { ...pagePin, load }, boxes, models, site });
        return isTaken ? { result: 'sent', at, cost } : { result: 'unclear', at, cost, said };
      } catch (error) {
        // The browser took the request and gave no answer, so the click may have happened.
        if (error.unsure) return { result: 'unclear', at: new Date().toISOString(), cost: null, said: '' };
        throw error;
      }
    }, PATIENCE);
  }
}

function register(context) {
  const send = new Send(bridgeOf(context));
  context.handle('send', 'press', request => send.press(request));
}

module.exports = { register, Send };
