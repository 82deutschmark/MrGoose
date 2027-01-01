'use strict';
/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The part of the Swan layout that lets an assistant such as Claude Code work in the open app. It opens the private
 *          line (assistant-line.cjs) when the window says that "Let an assistant work here" is on, hands each call to the
 *          window, where the desk answers it from the same state the screens use
 *          (client/src/app/swan/assistant/desk.store.ts), and carries the answer back. The line is closed when the switch or
 *          the layout goes off, when the window closes or loads again, and before the app quits; a call that still waits
 *          then ends with "Swan Singer is closing." Main decides nothing about a tool: it only knows the names.
 *          Ported from AssistantDesk.listen() and AssistantListener in the Mac app.
 * SRP/DRY check: Pass - the pipe is assistant-line.cjs, the tools' names are mcp/swan-catalog.cjs, locking a folder to the
 *          signed-in user is protectDirectory of electron/local-control.js, which is used and not changed.
 */
const { randomUUID } = require('node:crypto');
const { fail } = require('./problem.cjs');
const { Lines } = require('./whole-file.cjs');
const { listen, PATIENCE, STOPPED } = require('./assistant-line.cjs');
const { tools } = require('../../mcp/swan-catalog.cjs');

const CLOSING = 'Swan Singer is closing.';
/** What the app calls each tool in its list of calls. */
const TITLES = new Map(tools.map(tool => [tool.name, tool.title]));

class AssistantPart {
  #context;
  #line = null;
  #isLocked = false;
  /** Goes up whenever the line has to be closed, so that one that was still opening is not kept. */
  #turn = 0;
  /** Calls the window has not answered yet, by their id. */
  #waiting = new Map();
  #switching = new Lines();

  constructor(context) { this.#context = context; }

  /** The window says whether the owner's switch is on. Answers once the line is open or closed. */
  setOn(on) {
    if (typeof on !== 'boolean') throw fail('It was not clear whether assistants may work here, so nothing was changed.');
    if (!on) this.close();
    return this.#switching.run('switch', async () => {
      if (!on) return { on: false };
      if (this.#line) return { on: true };
      const turn = this.#turn;
      const line = await listen({ folder: this.#context.folder, protect: directory => this.#protect(directory), answer: call => this.#ask(call, turn) });
      // The switch, the layout or the window went off while it was opening.
      if (turn !== this.#turn) { line.stop(); return { on: false }; }
      this.#line = line;
      return { on: true };
    });
  }

  /** The window's answer to one call. */
  answer(id, answer) {
    if (typeof id !== 'string' || typeof answer?.text !== 'string' || typeof answer.failed !== 'boolean') throw fail('The answer to an assistant was not clear, so it was not passed on.');
    this.#settle(id, { text: answer.text, failed: answer.failed });
    return { done: true };
  }

  /** No more calls, and nobody waits any longer. */
  close() {
    this.#turn += 1;
    this.#line?.stop();
    this.#line = null;
    for (const id of [...this.#waiting.keys()]) this.#settle(id, { text: CLOSING, failed: true });
  }

  /** Once in a run of the app: the folder keeps its lock. */
  #protect(directory) {
    if (this.#isLocked) return;
    require('../local-control.js').protectDirectory(directory);
    this.#isLocked = true;
  }

  /** One call from the line to the window. Resolves with the window's answer. `turn`: the opening of the line it came over; a call
   *  that arrives over a line that was closed since is not passed on. */
  #ask(call, turn) {
    if (turn !== this.#turn || !this.#context.window()) return { text: CLOSING, failed: true };
    if (!TITLES.has(call.tool)) return { text: `This version of Swan Singer has no tool called ${call.tool}. Restart the assistant after an update.`, failed: true };
    const id = randomUUID();
    return new Promise(resolve => {
      // The helper has given up by then, so this only lets go of the call.
      const timer = setTimeout(() => this.#settle(id, { text: STOPPED, failed: true }), PATIENCE);
      this.#waiting.set(id, { resolve, timer });
      this.#context.emit('assistant', 'call', { id, tool: call.tool, title: TITLES.get(call.tool), arguments: call.arguments, by: call.by });
    });
  }

  #settle(id, answer) {
    const waiting = this.#waiting.get(id);
    if (!waiting) return;
    this.#waiting.delete(id);
    clearTimeout(waiting.timer);
    waiting.resolve(answer);
  }
}

function register(context) {
  const part = new AssistantPart(context);
  context.handle('assistant', 'setOn', on => part.setOn(on));
  context.handle('assistant', 'answer', (id, answer) => part.answer(id, answer));
  context.whenOff(() => part.close());
  context.beforeQuit(async () => part.close());
}

module.exports = { register, AssistantPart };
