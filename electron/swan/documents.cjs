'use strict';
/*
 * Author: Claude Opus 5.6; the documents filings, workbench and explored by Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The nine JSON documents of the Swan layout under {data}/swan, and its file dialogs: save a text, choose, read a
 *          chosen file, show, open a source, open a link. A document that cannot be read is moved aside and never written
 *          over. Answers DocumentsBridge and FilesBridge of client/src/app/swan/contracts/bridge.ts.
 * SRP/DRY check: Pass - the shapes inside the documents belong to the client's stores; whole-file.cjs does the writing. The
 *          standard layout's openSourceUrl opens a window of its own, while this layout uses the operator's own browser.
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const { fail } = require('./problem.cjs');
const { writeWhole, whenFree, Lines } = require('./whole-file.cjs');

/** One file each, `{name}.json`. The last three came with the Library's workbench and Explore: what was decided about submissions
 *  and notes, what sorting can make again, and what was found in the scenarios' worlds. */
const NAMES = ['dossier', 'library', 'notes', 'attempts', 'tries', 'chats', 'filings', 'workbench', 'explored'];
const TEXT_LIMIT = 25 * 1024 * 1024;
/** Documents, which their usual program shows. The library takes any file, and Windows would run or install many of the others. */
const SHOWS = new Set(['.pdf', '.txt', '.text', '.log', '.md', '.markdown', '.csv', '.tsv', '.json', '.jsonl', '.yaml', '.yml', '.html', '.htm', '.rtf', '.docx', '.odt',
  '.xlsx', '.ods', '.pptx', '.odp', '.epub', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.tif', '.tiff']);

const exists = file => fs.access(file).then(() => true, () => false);

/** UTF-8 or an error. The byte order mark stays, so that the text is the file's own. */
const decode = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);

class Documents {
  #folder;
  #lines = new Lines();
  /** The names that were read without a problem since the app started. Only these may be written. */
  #known = new Set();

  constructor(folder) { this.#folder = folder; }

  #file(name) {
    if (!NAMES.includes(name)) throw fail('There is no document of that name.');
    return path.join(this.#folder, `${name}.json`);
  }

  /** Renames to a name nothing has yet, because a rename on Windows writes over what is there. */
  async #moveAside(name, file) {
    let second = Math.floor(Date.now() / 1000);
    while (await exists(path.join(this.#folder, `${name}-unreadable-${second}.json`))) second++;
    const movedTo = `${name}-unreadable-${second}.json`;
    await whenFree(() => fs.rename(file, path.join(this.#folder, movedTo)));
    return movedTo;
  }

  async read(name) {
    const file = this.#file(name);
    return this.#lines.run(name, async () => {
      this.#known.delete(name);
      let bytes;
      // read only once for the whole run of the app, so a file that is held for a moment must not cost all of its work
      try { bytes = await whenFree(() => fs.readFile(file)); }
      catch (error) {
        if (error.code !== 'ENOENT') throw error;
        this.#known.add(name);
        return { saved: false };
      }
      let value;
      try { value = JSON.parse(decode(bytes).replace(/^\uFEFF/, '')); }
      catch {
        const movedTo = await this.#moveAside(name, file);
        this.#known.add(name);
        return { saved: false, movedTo };
      }
      this.#known.add(name);
      return { saved: true, value };
    });
  }

  async write(name, value) {
    const file = this.#file(name);
    // turned into text now, so that the order of the calls is the order of the contents
    const text = JSON.stringify(value);
    if (text === undefined) throw fail('There was nothing to save.');
    return this.#lines.run(name, async () => {
      if (!this.#known.has(name)) throw fail('The file on disk was not read, so nothing is saved over it.');
      await writeWhole(file, text);
      return { savedAt: new Date().toISOString() };
    });
  }

  async setAside(name) {
    const file = this.#file(name);
    return this.#lines.run(name, async () => ({ movedTo: await this.#moveAside(name, file) }));
  }

  idle() { return this.#lines.idle(); }
}

/** A name the save dialog can offer. Titles of scenarios hold colons and slashes, which Windows does not take. */
const fileName = name => String(name ?? '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/[. ]+$/, '').slice(0, 150) || 'Untitled';
const fileKinds = kinds => (Array.isArray(kinds) ? kinds : [])
  .filter(kind => typeof kind?.name === 'string' && Array.isArray(kind.extensions))
  .map(kind => ({ name: kind.name, extensions: kind.extensions.filter(extension => typeof extension === 'string') }));

class Files {
  #dialog; #shell; #folder; #window;
  /** Paths the operator picked or dropped, which may be read, and those that may be shown in their folder. */
  #readable = new Set();
  #shown = new Set();

  constructor({ dialog, shell, folder, window }) { this.#dialog = dialog; this.#shell = shell; this.#folder = folder; this.#window = window; }

  /** Without a window the dialog stands alone. */
  #ask(kind, owner, options) { return owner ? this.#dialog[kind](owner, options) : this.#dialog[kind](options); }

  /** `owner`: the window the dialog belongs to; the Compare window gives its own. */
  async saveText({ title, name, text, kinds } = {}, owner = this.#window()) {
    if (typeof text !== 'string') throw fail('There was nothing to save.');
    const answer = await this.#ask('showSaveDialog', owner, { title: String(title ?? ''), defaultPath: fileName(name), filters: fileKinds(kinds) });
    if (answer.canceled || !answer.filePath) return { path: null };
    await writeWhole(answer.filePath, text);
    this.#shown.add(answer.filePath);
    return { path: answer.filePath };
  }

  async #describe(file) {
    const found = await fs.stat(file);
    return { path: file, name: path.basename(file), isFolder: found.isDirectory(), size: found.isDirectory() ? 0 : found.size };
  }

  async choose({ title, what, kinds } = {}) {
    const properties = { file: ['openFile'], files: ['openFile', 'multiSelections'], folder: ['openDirectory'] };
    if (!Object.hasOwn(properties, what)) throw fail('It was not clear what to choose.');
    const answer = await this.#ask('showOpenDialog', this.#window(), { title: String(title ?? ''), properties: properties[what], filters: what === 'folder' ? [] : fileKinds(kinds) });
    if (answer.canceled) return { files: [] };
    const files = await Promise.all(answer.filePaths.map(file => this.#describe(file)));
    for (const file of files) { this.#readable.add(file.path); this.#shown.add(file.path); }
    return { files };
  }

  /** `file`: the path the preload took from the dropped File. It is empty for something that is not on disk. */
  async dropped(file) {
    if (typeof file !== 'string' || !path.isAbsolute(file)) throw fail('That is not a file on this computer.');
    const found = await this.#describe(file);
    this.#readable.add(file);
    return found;
  }

  async readText(file) {
    if (!this.#readable.has(file)) throw fail('That file was not chosen here, so it was not read.');
    const name = path.basename(file);
    const found = await fs.stat(file);
    if (!found.isFile()) throw fail(`${name} is a folder, not a file.`);
    if (found.size > TEXT_LIMIT) throw fail(`${name} is larger than 25 MB.`);
    const bytes = await fs.readFile(file);
    try { return { text: decode(bytes) }; } catch { throw fail(`${name} is not saved as UTF-8 text.`); }
  }

  showInFolder(file) {
    if (!this.#shown.has(file)) throw fail('That file was not saved or chosen here, so it is not shown.');
    this.#shell.showItemInFolder(file);
    return { done: true };
  }

  async openSource(file) {
    // a colon would name a drive or a hidden stream of the file
    if (typeof file !== 'string' || !file || /[/\\:\u0000]/.test(file) || file === '.' || file === '..') throw fail('There is no source file of that name.');
    const whole = path.join(this.#folder, 'sources', file);
    const found = await fs.lstat(whole).catch(() => null);
    if (!found?.isFile()) throw fail(`${file} is not in the library's folder any more.`);
    if (!SHOWS.has(path.extname(file).toLowerCase())) { this.#shell.showItemInFolder(whole); return { done: true }; }
    // the answer is the computer's own words, "" when it worked
    const said = await this.#shell.openPath(whole);
    if (said) { console.error('[mrgoose] swan:files:openSource:', said); throw fail(`${file} could not be opened. No program on this computer may be set for it.`); }
    return { done: true };
  }

  /** The folder of the layout's own files. It is made when nothing was saved yet. */
  async showSettings() {
    await fs.mkdir(this.#folder, { recursive: true });
    const said = await this.#shell.openPath(this.#folder);
    if (said) { console.error('[mrgoose] swan:files:showSettings:', said); throw fail('The folder with the settings could not be opened.'); }
    return { done: true };
  }

  async openLink(url) {
    let link;
    try { link = new URL(url); } catch { throw fail('That is not a web address.'); }
    if (link.protocol !== 'http:' && link.protocol !== 'https:') throw fail('Only http and https links are opened.');
    await this.#shell.openExternal(link.href);
    return { done: true };
  }
}

function register({ handle, beforeQuit, folder, files }) {
  const documents = new Documents(folder);
  beforeQuit(() => documents.idle());
  handle('documents', 'read', name => documents.read(name));
  handle('documents', 'write', (name, value) => documents.write(name, value));
  handle('documents', 'setAside', name => documents.setAside(name));
  handle('files', 'saveText', request => files.saveText(request));
  handle('files', 'choose', request => files.choose(request));
  handle('files', 'dropped', file => files.dropped(file));
  handle('files', 'readText', file => files.readText(file));
  handle('files', 'showInFolder', file => files.showInFolder(file));
  handle('files', 'openSource', file => files.openSource(file));
  handle('files', 'showSettings', () => files.showSettings());
  handle('files', 'openLink', url => files.openLink(url));
}

module.exports = { register, Documents, Files, NAMES };
