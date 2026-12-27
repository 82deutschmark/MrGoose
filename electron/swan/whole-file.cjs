'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Writes a file whole or not at all: to a temporary file beside it, then renamed. And runs the work on one name in
 *          the order it was asked for. Used by the layout choice, the documents and "save to file".
 * SRP/DRY check: Pass - no such helper existed in electron/; the three users share this one.
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { setTimeout: pause } = require('node:timers/promises');

// On Windows a virus scanner or a sync program can hold a file for a moment, and reading or renaming it is refused meanwhile.
const HELD = new Set(['EPERM', 'EACCES', 'EBUSY']);
const TRIES = 6;

/** Does `work` on a file, and again a few times, within half a second, while another program holds the file. */
async function whenFree(work) {
  for (let attempt = 1; ; attempt++) {
    try { return await work(); }
    catch (error) { if (!HELD.has(error.code) || attempt === TRIES) throw error; }
    await pause(30 * attempt);
  }
}

/** `text` as UTF-8, without a byte order mark and with its line endings as they are. The folder is made when it is missing. */
async function writeWhole(file, text) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    const handle = await fs.open(temporary, 'wx');
    try { await handle.writeFile(text, 'utf8'); await handle.sync(); } finally { await handle.close(); }
    await whenFree(() => fs.rename(temporary, file));
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => {});   // the first error is the one that counts
    throw error;
  }
}

/** One piece of work at a time for each name, in the order asked. A failed one does not stop the next. */
class Lines {
  #ends = new Map();

  run(name, work) {
    const result = (this.#ends.get(name) ?? Promise.resolve()).then(work);
    this.#ends.set(name, result.then(() => {}, () => {}));
    return result;
  }

  /** Resolves once everything asked so far is done, well or not. */
  async idle() { await Promise.all(this.#ends.values()); }
}

module.exports = { writeWhole, whenFree, Lines };
