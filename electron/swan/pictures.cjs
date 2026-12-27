'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The pictures of the Swan layout's chats, in {data}/swan/pictures: save, read, open, remove, and the form a model server
 *          takes them in. The page makes them small enough; only real PNG and JPEG files are taken. Ported from ChatPicture.swift.
 * SRP/DRY check: Pass - the only code that touches that folder. Which chat has which picture is the client's ChatStore.
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { fail } = require('./problem.cjs');
const { writeWhole } = require('./whole-file.cjs');

const MOST_BYTES = 5_000_000;
/** Only names given here. So a saved chat can never point at another file. */
const NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg)$/;
const KINDS = {
  'image/png': { extension: 'png', begins: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
  'image/jpeg': { extension: 'jpg', begins: Buffer.from([0xff, 0xd8, 0xff]) },
};
const typeOf = file => file.endsWith('.png') ? 'image/png' : 'image/jpeg';

class Pictures {
  #folder; #shell;
  /** `shell()`: Electron's, for opening. */
  constructor({ folder, shell }) { this.#folder = path.join(folder, 'pictures'); this.#shell = shell; }

  #path(file) {
    if (typeof file !== 'string' || !NAME.test(file)) throw fail('There is no picture of that name.');
    return path.join(this.#folder, file);
  }

  async save({ bytes, type } = {}) {
    const kind = Object.hasOwn(KINDS, type) ? KINDS[type] : null;
    if (!kind || !(bytes instanceof Uint8Array)) throw fail('Only PNG and JPEG pictures can be kept.');
    if (bytes.length > MOST_BYTES) throw fail('That picture is larger than 5 MB.');
    const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (!data.subarray(0, kind.begins.length).equals(kind.begins)) throw fail('That is not a picture of the kind it says.');
    const file = `${randomUUID()}.${kind.extension}`;
    await writeWhole(path.join(this.#folder, file), data);
    return { file };
  }

  async read({ file } = {}) { return { bytes: new Uint8Array(await fs.readFile(this.#path(file))), type: typeOf(file) }; }

  async open({ file } = {}) {
    const whole = this.#path(file);
    if (!await fs.stat(whole).then(found => found.isFile(), () => false)) throw fail('Picture gone');
    const said = await this.#shell().openPath(whole);
    if (said) { console.error('[mrgoose] swan:pictures:open:', said); throw fail('The picture could not be opened. No program on this computer may be set for it.'); }
    return { done: true };
  }

  async remove({ files } = {}) {
    if (!Array.isArray(files)) throw fail('It was not clear which pictures to remove.');
    const paths = files.map(file => this.#path(file));   // all are looked at before one goes
    await Promise.all(paths.map(whole => fs.rm(whole, { force: true })));
    return { done: true };
  }

  /** The picture as text, the form a model server takes. Null when the file is gone. */
  async address(file) {
    const whole = this.#path(file);
    try { return `data:${typeOf(file)};base64,${(await fs.readFile(whole)).toString('base64')}`; } catch { return null; }
  }
}

function register({ handle, folder }) {
  const pictures = new Pictures({ folder, shell: () => require('electron').shell });
  for (const name of ['save', 'read', 'open', 'remove']) handle('pictures', name, request => pictures[name](request));
}

module.exports = { register, Pictures };
