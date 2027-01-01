'use strict';
/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Keeps the steps of each attempt whose result was opened, one file for each run in {data}/swan/steps, and finds them
 *          again there. Gives each kept run's stamp, a short text that changes when its steps do, without opening any of them,
 *          and the names of the tools called in kept runs for the Library. They are not in attempts.json: that file is held in
 *          memory and written whole each time, while the steps of one run come to 50 KB on average and were seen to reach
 *          350 KB. Answers StepsBridge of client/src/app/swan/contracts/bridge.ts. Ported from the Mac's StepStore.swift.
 * SRP/DRY check: Pass - what a run's steps are is the client's (core/run-steps.ts); asking the Arena and the saved results is
 *          steps/steps.store.ts; writing whole and in the order asked is whole-file.cjs.
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const { fail } = require('./problem.cjs');
const { writeWhole, whenFree, Lines } = require('./whole-file.cjs');

/** Ids come from the Arena, so one that could lead out of the folder gets no file. */
const ID = /^[A-Za-z0-9_-]{1,120}$/;
/** How many files are open at once when many runs are looked at. */
const AT_ONCE = 8;

const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Steps as the client keeps them: a list, whatever else is said about the run. */
const areSteps = value => isRecord(value) && Array.isArray(value.list);

/** `work` on every item, a few at a time, in no promised order. */
async function each(items, work) {
  const left = [...items];
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, left.length) }, async () => {
    while (left.length) await work(left.pop());
  }));
}

class StepFiles {
  #folder;
  #lines = new Lines();

  /** `folder`: {data}/swan. The files are in the folder steps inside it. */
  constructor(folder) { this.#folder = path.join(folder, 'steps'); }

  #file(id) { return typeof id === 'string' && ID.test(id) ? path.join(this.#folder, `${id}.json`) : null; }

  /** Null when nothing is kept, and also for a file that cannot be read: the Arena still has the same steps, so they are simply read again. */
  async #read(id) {
    const file = this.#file(id);
    if (!file) return null;
    try {
      const value = JSON.parse((await whenFree(() => fs.readFile(file, 'utf8'))).replace(/^\uFEFF/, ''));
      return areSteps(value) ? value : null;
    } catch { return null; }
  }

  /** Behind a write of the same run that is under way. */
  async kept({ id } = {}) { return { steps: this.#file(id) ? await this.#lines.run(id, () => this.#read(id)) : null }; }

  /** `kept` is false for an id that gets no file. */
  async keep({ id, steps } = {}) {
    if (!areSteps(steps)) throw fail('There were no steps to keep.');
    const file = this.#file(id);
    if (!file) return { kept: false };
    // turned into text now, so that the order of the calls is the order of the contents
    const text = JSON.stringify(steps);
    return this.#lines.run(id, async () => { await writeWhole(file, text); return { kept: true }; });
  }

  /** For every run kept here, "kept {when it was written} {its size}". Opens none of the files, so it is quick also for thousands. */
  async stamps() {
    let names;
    try { names = await fs.readdir(this.#folder); }
    catch (error) { if (error.code !== 'ENOENT') throw error; names = []; }
    const stamps = {};
    await each(names.filter(name => name.endsWith('.json') && ID.test(name.slice(0, -5))), async name => {
      // one that went away meanwhile is simply not kept any more
      const about = await fs.stat(path.join(this.#folder, name)).catch(() => null);
      if (about?.isFile()) stamps[name.slice(0, -5)] = `kept ${about.mtimeMs} ${about.size}`;
    });
    return { stamps };
  }

  /** The tools called in those of these runs that are kept here, by the run's id and in the order they were called. A kept run
   *  without a tool has an empty list; one that is not kept is left out. */
  async tools({ ids } = {}) {
    if (!Array.isArray(ids)) throw fail('It was not clear which runs to count the tools of.');
    const tools = {};
    await each(new Set(ids.filter(id => this.#file(id))), async id => {
      const steps = await this.#read(id);
      if (steps) tools[id] = steps.list.filter(step => step?.kind === 'tool' && typeof step.tool === 'string').map(step => step.tool);
    });
    return { tools };
  }

  idle() { return this.#lines.idle(); }
}

function register({ handle, beforeQuit, folder }) {
  const steps = new StepFiles(folder);
  beforeQuit(() => steps.idle());
  for (const name of ['kept', 'keep', 'tools']) handle('steps', name, request => steps[name](request));
  handle('steps', 'stamps', () => steps.stamps());
}

module.exports = { register, StepFiles };
