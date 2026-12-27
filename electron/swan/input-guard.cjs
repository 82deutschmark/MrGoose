'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Passes the operator's clicks, scrolling and typing on the live picture to the page, and never one that would press
 *          the page's own Send. Before each press and release of a mouse button, each key and each text it asks arena-page.js
 *          whether that would send; if so, or if the page does not answer, it is not passed on and the rest is dropped. While
 *          one is passed on and for a second after it, a shield in the helper's world stops a click on Send and the sending of
 *          its form, in case the page moved or submits late.
 *          The rules are docs/swan-layout-contracts.md, section 5, point 7. Printable characters come as `text`; a key only
 *          acts, except Enter, which also makes its line break.
 * SRP/DRY check: Pass - what counts as Send is decided in arena-page.js alone. launch-guard.cjs guards agents and is not changed.
 */
const { fail } = require('./problem.cjs');

const USE_SEND = 'Use the app\'s Send button. The picture does not press the page\'s own Send.';
const QUESTION = 'The page is asking something after Send was pressed. The picture does not answer that. Bring the page forward and answer it there.';
const NO_ANSWER = 'The page did not answer, so the click was not passed on.';
const MOST_EVENTS = 500, MOST_TEXT = 1_000_000;

/** Runs beside the page: page-driver.cjs sends it as text, so it uses only `swan` and its input. */
const PASS = async (swan, { pageId, events }) => {
  const tab = swan.need(pageId);
  await swan.attach(tab);
  const give = (method, values) => swan.within(tab.cdp.send(method, values), 5000);
  const held = () => [...tab.down].reduce((sum, button) => sum + { left: 1, right: 2, middle: 4 }[button], 0);
  const letGo = async () => {
    // a button that was pressed is let go outside the page, so that nothing on it stays held
    for (const button of [...tab.down]) {
      tab.down.delete(button);
      await give('Input.dispatchMouseEvent', { type: 'mouseReleased', x: -50, y: -50, button, buttons: held(), clickCount: 1 }).catch(() => {});
    }
  };
  for (const { look, method, values, button, press } of events) {
    if (look) {
      let sends = null, asks = false;
      try { ({ sends, asks } = await swan.ask(tab, 'wouldSend', [look], { ms: 3000 })); } catch { /* no answer */ }
      if (sends !== false) {
        await letGo();
        await swan.ask(tab, 'passed', [], { ms: 3000 }).catch(() => {});
        return { ended: asks ? 'question' : sends ? 'send' : 'silent' };
      }
    }
    // a release whose press was not passed on has nothing to let go
    const isLoose = button && !press && !tab.down.has(button);
    if (press) tab.down.add(button);
    else if (button) tab.down.delete(button);
    if (!isLoose) await give(method, method === 'Input.dispatchMouseEvent' ? { ...values, buttons: held() } : values);
    if (!look) continue;
    // the click can have led to another page, and then nothing was stopped
    const after = await swan.ask(tab, 'passed', [], { ms: 3000 }).catch(() => null);
    if (after?.stopped) return { ended: after.asks ? 'question' : 'send' };
  }
  return { ended: null };
};

// ── What the client sends, as Chrome's DevTools protocol takes it ──

const CODES = {
  Backspace: 8, Tab: 9, Enter: 13, NumpadEnter: 13, ShiftLeft: 16, ShiftRight: 16, ControlLeft: 17, ControlRight: 17, AltLeft: 18, AltRight: 18, Escape: 27, Space: 32,
  PageUp: 33, PageDown: 34, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Insert: 45, Delete: 46,
  Semicolon: 186, Equal: 187, Comma: 188, Minus: 189, Period: 190, Slash: 191, Backquote: 192, BracketLeft: 219, Backslash: 220, BracketRight: 221, Quote: 222,
};
/** Windows' number for a key. Letters go by what the key says, so shortcuts are right on every keyboard. */
function numberOf(key, code) {
  if (/^[a-z]$/i.test(key)) return key.toUpperCase().charCodeAt(0);
  const digit = /^(Digit|Numpad)(\d)$/.exec(code), letter = /^Key([A-Z])$/.exec(code), row = /^F(\d{1,2})$/.exec(code);
  if (digit) return Number(digit[2]) + (digit[1] === 'Digit' ? 48 : 96);
  if (letter) return letter[1].charCodeAt(0);
  if (row) return 111 + Number(row[1]);
  return Object.hasOwn(CODES, code) ? CODES[code] : 0;
}

const wrong = () => fail('The picture passed on something the page cannot take, so nothing was done.');
const number = value => { if (!Number.isFinite(value) || Math.abs(value) > 100_000) throw wrong(); return value; };
const word = value => { if (typeof value !== 'string' || !value || value.length > 40) throw wrong(); return value; };
const modifiersOf = value => (value?.alt === true ? 1 : 0) + (value?.ctrl === true ? 2 : 0) + (value?.shift === true ? 8 : 0);

function mouse(type, event, rest) {
  return { method: 'Input.dispatchMouseEvent', values: { type, x: number(event.x), y: number(event.y), modifiers: modifiersOf(event.modifiers), ...rest } };
}
function button(event) {
  if (!['left', 'right', 'middle'].includes(event.button)) throw wrong();
  const press = event.type === 'down', clickCount = Math.min(3, Math.max(1, Math.trunc(number(event.clicks))));
  return { ...mouse(press ? 'mousePressed' : 'mouseReleased', event, { button: event.button, clickCount }), button: event.button, press, look: { what: 'point', x: event.x, y: event.y } };
}
function stroke(event) {
  const key = word(event.key), code = typeof event.code === 'string' ? event.code.slice(0, 40) : '';
  const isEnter = key === 'Enter' || code === 'Enter' || code === 'NumpadEnter', isSpace = key === ' ' || key === 'Spacebar' || code === 'Space';
  const isDown = event.type === 'keydown';
  return {
    method: 'Input.dispatchKeyEvent',
    values: {
      type: isDown ? (isEnter ? 'keyDown' : 'rawKeyDown') : 'keyUp', key, code, windowsVirtualKeyCode: numberOf(key, code), modifiers: modifiersOf(event.modifiers),
      ...(isDown && isEnter ? { text: '\r', unmodifiedText: '\r' } : {}),
    },
    look: { what: isEnter ? 'enter' : isSpace ? 'space' : 'key', ctrl: event.modifiers?.ctrl === true },
  };
}
const KINDS = {
  down: button, up: button, keydown: stroke, keyup: stroke,
  move: event => mouse('mouseMoved', event, {}),
  wheel: event => mouse('mouseWheel', event, { deltaX: number(event.dx), deltaY: number(event.dy) }),
  text: event => {
    if (typeof event.text !== 'string' || event.text.length > MOST_TEXT) throw wrong();
    // Chrome takes a line break alone as Enter in a box of one line, and sends its form
    return { method: 'Input.insertText', values: { text: event.text }, look: { what: /^[\r\n]+$/.test(event.text) ? 'breaks' : 'text' } };
  },
};
function forPage(event) {
  if (!Object.hasOwn(KINDS, event?.type)) throw wrong();
  return KINDS[event.type](event);
}

/** Passes the events on, in their order. Throws `use-send` for one that would have sent, and a plain problem for one that
 *  would have answered the page's question after a press of Send. */
async function passOn(driver, pageId, events) {
  if (!Array.isArray(events) || events.length > MOST_EVENTS) throw wrong();
  const { ended } = await driver.run(PASS, { pageId, events: events.map(forPage) });
  if (ended === 'send') throw fail(USE_SEND, 'use-send');
  if (ended === 'question') throw fail(QUESTION);
  if (ended === 'silent') throw fail(NO_ANSWER);
  return { done: true };
}

module.exports = { passOn, forPage };
