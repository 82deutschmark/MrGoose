'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The choice between the standard layout and the Swan Singer layout, kept in {data}/swan/layout.json. Off until the
 *          operator turns it on; a missing or unreadable file means off. Nothing is written until a choice is made.
 * SRP/DRY check: Pass - only this choice. Writing goes through whole-file.cjs.
 */
const fs = require('node:fs');
const path = require('node:path');
const { fail } = require('./problem.cjs');
const { writeWhole, Lines } = require('./whole-file.cjs');

class LayoutChoice {
  #file;
  #lines = new Lines();
  #isOn;

  /** `folder`: {data}/swan. Read once, at the start; from then on this object is the only one that changes it. */
  constructor(folder) {
    this.#file = path.join(folder, 'layout.json');
    this.#isOn = this.#read();
  }

  #read() {
    try { return JSON.parse(fs.readFileSync(this.#file, 'utf8'))?.swan === true; }
    catch (error) {
      if (error.code !== 'ENOENT') console.error('[mrgoose] the layout choice could not be read, so the standard layout is used:', error.message);
      return false;
    }
  }

  get isOn() { return this.#isOn; }

  /** Takes effect once it is on disk, so that a choice that could not be kept is not half made. */
  set(choice) {
    if (typeof choice?.swan !== 'boolean') return Promise.reject(fail('The layout was not changed, because the choice was not clear.'));
    const { swan } = choice;
    return this.#lines.run('layout', async () => {
      await writeWhole(this.#file, JSON.stringify({ swan }) + '\n');
      this.#isOn = swan;
      return { swan };
    });
  }

  idle() { return this.#lines.idle(); }
}

module.exports = { LayoutChoice };
