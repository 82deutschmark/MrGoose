'use strict';
/*
 * Author: Claude Opus 5.6; Claude Mythos 5.2 (31-Dec-2026: a chat, a click that certainly missed, and the assistants' desk)
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: Presses the Arena page's own Send. The only code of MrGoose that does. Each press is asked for with an id of its
 *          own: by the operator's press of the app's Send button, by each send of a series, by the one more try after a click
 *          that certainly missed, and by the assistants' desk for an assistant's send (docs/31-Dec-2026-mac-parity-plan.md,
 *          decisions 1 and 2). All of them come from the main window, as send.press; a part of the main process would ask
 *          through sendOf(context). It looks at the page once more, refuses when anything differs from what the asker was
 *          shown, clicks once with a real click behind the guard of arena-page.js, and waits for a run: up to 15 seconds, 30
 *          in a chat.
 *          Before the click everything that goes wrong is a problem and means "not sent". From the click on there are three
 *          answers. `sent`: the page shows a run. `missed`: it is certain that no click got through to Send, so nothing was
 *          sent, and the asker may go through the whole of it once more, under a new id. `unclear`: anything else. It never
 *          clicks a second time for one id, and never tries again by itself. `missed` is given only to an asker that says it
 *          knows the word (`knowsMissed`); any other gets `unclear` for it, as before, and so never takes a miss for a send.
 *          MrGoose's own tools for agents do not reach this, and launch-guard.cjs keeps refusing them.
 *          The order of the checks is that of Swan Singer's Sending.swift and ArenaPage.send. Copyright (c) 2026 Mark Barney,
 *          MIT License; see NOTICE.
 * SRP/DRY check: Pass - launch-guard.cjs keeps MrGoose's own agents from sending and is not changed. Drafts and what the Arena
 *          would refuse are checked by whoever asks, before. Submitting a finished run to the judge is no send: page-calls.cjs, judge.
 */
const { fail } = require('./problem.cjs');
const { bridgeOf } = require('./swan-bridge.cjs');

const PATIENCE = 3000;   // a look at a tab may be under way; anything longer and the press is refused
const ID = /^[\w-]{8,100}$/;

/** Runs beside the page: page-driver.cjs sends it as text, so it uses only `swan` and its input. */
const PRESS_SEND = async (swan, { pin, boxes, models, site, chat }) => {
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
    // The helper first puts away a verdict that was left open, and waits a moment for a Send that is off or not drawn yet.
    const aim = await swan.ask(tab, 'send', [pin.scenarioId, boxes, chat, set.model, site], { sending: true, ms: 40000 });
    if (aim.problem) throw swan.trouble(aim.problem);
    if (!aim.at) throw swan.trouble('The click did not reach Send, so nothing was sent.');
    await swan.check(pin);
    at = new Date().toISOString();
    // From here on it may have been sent, so nothing that goes wrong may read as if it was not.
    // A press that did not land on Send was let go outside the page, and that makes no click.
    if (!await swan.press(tab, aim.at)) return { at, cost, isTaken: false, isMissed: true, said: '' };
    const taken = await swan.ask(tab, 'sent', [], { sending: true, ms: 40000 });
    const said = taken.said ?? '';
    // Certain only when the page says nothing either: with words from it, it saw something.
    return { at, cost, isTaken: taken.set === true, isMissed: taken.set === false && taken.missed === true && !said, said };
  } catch (error) {
    if (!at) throw error;
    return { at, cost, isTaken: false, isMissed: false, said: '' };
  }
};

function checkedRequest(bridge, request) {
  const { pin, sendId, boxes, models, site, load, chat, knowsMissed } = request ?? {};
  const wrong = what => fail(`The app did not say ${what}, so nothing was sent.`);
  if (typeof sendId !== 'string' || !ID.test(sendId)) throw wrong('which press this is');
  if (!Number.isInteger(load) || load < 1) throw wrong('which page it had read');
  if (!Array.isArray(boxes) || !boxes.every(box => ['key', 'place', 'service', 'value'].every(name => typeof box?.[name] === 'string'))) throw wrong('what is in the form');
  if (!boxes.length) throw fail('The page shows no form, so nothing was sent.');
  if (new Set(boxes.map(box => box.key)).size !== boxes.length) throw wrong('what is in each box');
  if (!Array.isArray(models) || !models.every(name => typeof name === 'string' && name) || new Set(models).size !== models.length) throw wrong('which models this is for');
  if (site !== null && typeof site !== 'string') throw wrong('which custom site this is for');
  // Left out or null where the page is no chat, or the asker did not look. With it, the page has to be in that chat and as far as it was.
  if (chat != null && (typeof chat.id !== 'string' || chat.id.length > 200 || typeof chat.begun !== 'boolean')) throw wrong('which chat this is for');
  return {
    pin: bridge.checkedPin(pin, true), sendId, load, models, site, chat: chat == null ? null : { id: chat.id, begun: chat.begun }, knowsMissed: knowsMissed === true,
    boxes: boxes.map(({ key, place, service, value }) => ({ key, place, service, value })),
  };
}

class Send {
  constructor(bridge) {
    this.bridge = bridge;
    this.seen = new Set();   // every press since the app started
  }

  /** One press. A series, and the one more try after `missed`, ask again with a new `sendId`; one that was seen is refused. */
  async press(request) {
    const { pin, sendId, load, boxes, models, site, chat, knowsMissed } = checkedRequest(this.bridge, request);
    if (this.seen.has(sendId)) throw fail('This press of Send was already taken, so it was not done again. Look at Attempts.');
    this.seen.add(sendId);
    return this.bridge.onPage(pin, async pagePin => {
      try {
        const { at, cost, isTaken, isMissed, said } = await this.bridge.driver.run(PRESS_SEND, { pin: { ...pagePin, load }, boxes, models, site, chat });
        if (isTaken) return { result: 'sent', at, cost };
        return isMissed && knowsMissed ? { result: 'missed', at, cost, said: '' } : { result: 'unclear', at, cost, said };
      } catch (error) {
        // The browser took the request and gave no answer, so the click may have happened.
        if (error.unsure) return { result: 'unclear', at: new Date().toISOString(), cost: null, said: '' };
        throw error;
      }
    }, PATIENCE);
  }
}

const sends = new WeakMap();
/** The one Send of a context of ipc.cjs: for the main window's call, and for any part of the main process that has to send. */
function sendOf(context) {
  let send = sends.get(context);
  if (!send) {
    send = new Send(bridgeOf(context));
    sends.set(context, send);
  }
  return send;
}

function register(context) {
  const send = sendOf(context);
  context.handle('send', 'press', request => send.press(request));
}

module.exports = { register, Send, sendOf };
