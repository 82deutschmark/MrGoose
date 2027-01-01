'use strict';
/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What is kept of each Arena tab's form, in {data}/swan/forms: one file for each tab, so that writing one never touches
 *          another's. A file is written whole or not at all, goes when nothing is left to keep, and one that cannot be read is
 *          put aside under another name and never written over. Answers FormsBridge of
 *          client/src/app/swan/contracts/bridge.ts. Ported from FormStore in the Mac's KeptForms.swift.
 * SRP/DRY check: Pass - what is kept of a form and when is the client's (core/kept-forms.ts and the Arena's tabs); writing whole
 *          and in the order asked is whole-file.cjs. documents.cjs holds documents by fixed name and no file for each tab.
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const { fail } = require('./problem.cjs');
const { writeWhole, whenFree, Lines } = require('./whole-file.cjs');

/** A Swan tab's id is a UUID the client makes. Nothing else names a file here, so no id can lead out of the folder. */
const TAB = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const exists = file => fs.access(file).then(() => true, () => false);
/** UTF-8 or an error, as documents.cjs reads its own. */
const decode = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value);

class KeptFormFiles {
  #folder;
  #lines = new Lines();

  /** `folder`: {data}/swan. The files are in the folder forms inside it. */
  constructor(folder) { this.#folder = path.join(folder, 'forms'); }

  #file(tab) {
    if (typeof tab !== 'string' || !TAB.test(tab)) throw fail('That is not a tab of the Arena, so nothing is kept for it.');
    return path.join(this.#folder, `${tab}.json`);
  }

  /** The tabs that something is kept of, for when the list of tabs itself is lost. Files that were put aside are not among them. */
  async tabs() {
    let names;
    try { names = await fs.readdir(this.#folder); }
    catch (error) { if (error.code !== 'ENOENT') throw error; names = []; }
    return { tabs: names.filter(name => name.endsWith('.json') && TAB.test(name.slice(0, -5))).map(name => name.slice(0, -5)) };
  }

  /**
   * `kept` is null when there is no file. `unreadable` says that there is one and that it could not be read: it stays where it
   * is until the next write, which puts it aside first when asked to.
   */
  async read(tab) {
    const file = this.#file(tab);
    return this.#lines.run(tab, async () => {
      let bytes;
      try { bytes = await whenFree(() => fs.readFile(file)); }
      catch (error) {
        if (error.code === 'ENOENT') return { kept: null, unreadable: false };
        console.error('[mrgoose] swan:forms:read:', error.code ?? error);
        return { kept: null, unreadable: true };
      }
      let value;
      try { value = JSON.parse(decode(bytes).replace(/^\uFEFF/, '')); } catch { return { kept: null, unreadable: true }; }
      return isRecord(value) ? { kept: value, unreadable: false } : { kept: null, unreadable: true };
    });
  }

  /** Renames to a name nothing has yet, because a rename on Windows writes over what is there. Gives the new name. */
  async #putAside(tab, file) {
    let second = Math.floor(Date.now() / 1000);
    const name = () => `unreadable-${second}-${tab.slice(0, 8)}.json`;
    while (await exists(path.join(this.#folder, name()))) second++;
    await whenFree(() => fs.rename(file, path.join(this.#folder, name())));
    return name();
  }

  /**
   * `value` null means that nothing is left to keep, and the file goes. `settingAside` is for when the file there could not be
   * read: it is kept under another name first, which is given back as `aside`, and never written over.
   */
  async write(tab, value, settingAside = false) {
    const file = this.#file(tab);
    if (value !== null && !isRecord(value)) throw fail('There was nothing to keep.');
    // turned into text now, so that the order of the calls is the order of the contents
    const text = value === null ? null : JSON.stringify(value);
    return this.#lines.run(tab, async () => {
      const isThere = await exists(file);
      const aside = settingAside === true && isThere ? await this.#putAside(tab, file) : null;
      if (text === null) {
        if (isThere && aside === null) await whenFree(() => fs.rm(file, { force: true }));
        return { aside };
      }
      await writeWhole(file, text);
      return { aside };
    });
  }

  idle() { return this.#lines.idle(); }
}

function register({ handle, beforeQuit, folder }) {
  const forms = new KeptFormFiles(folder);
  // what was typed in the last seconds is handed over while the page flushes; the app waits here until it is on disk
  beforeQuit(() => forms.idle());
  handle('forms', 'read', tab => forms.read(tab));
  handle('forms', 'write', (tab, value, settingAside) => forms.write(tab, value, settingAside));
  handle('forms', 'tabs', () => forms.tabs());
}

module.exports = { register, KeptFormFiles };
