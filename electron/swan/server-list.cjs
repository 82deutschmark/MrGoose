'use strict';
/*
 * Author: Claude Opus 5.6; a server that left the list counts as not reached, by Claude Mythos 5.2
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: Which model servers the Swan layout may speak to: this computer's LM Studio, those the operator added and those found
 *          on the own Tailscale network. Checks and tidies addresses, and keeps the list with the encrypted keys in
 *          {data}/swan/model-servers.json. Only private addresses are taken. Ported from ServerList.swift and the address
 *          rules of LocalModels.swift.
 * SRP/DRY check: Pass - no request is made here. Keys are wrapped by the system as in electron/secure-key.js; that file holds one
 *          key of the backend's own, not a list. Writing whole files is whole-file.cjs.
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const { because } = require('./model-cause.cjs');
const { fail } = require('./problem.cjs');
const { writeWhole, Lines } = require('./whole-file.cjs');

const FILE = 'model-servers.json';
const LONGEST_NAME = 80, LONGEST_KEY = 4000;
const NO_ADDRESS = 'That does not look like an address. Try something like 192.168.1.5:1234.';
const NOT_PRIVATE = 'Only machines on your own network or Tailscale can be added.';

/** An IPv4 address of this computer, a home or office network, or Tailscale (100.64 to 100.127). */
function isPrivateNumber(host) {
  const parts = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)?.slice(1).map(Number);
  if (!parts || parts.some(part => part > 255)) return false;
  const [first, second] = parts;
  return first === 127 || first === 10 || (first === 192 && second === 168) || (first === 172 && second >= 16 && second <= 31) || (first === 100 && second >= 64 && second <= 127);
}

/** `address` whole. URL turns every way of writing a number into four parts first, so a public one cannot hide in it. */
function isPrivate(address) {
  let url;
  try { url = new URL(address); } catch { return false; }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  // a name without a dot, such as "box", is looked up on the own network or Tailscale
  return host === 'localhost' || /^[^.].*\.(local|ts\.net)$/.test(host) || /^[a-z][a-z0-9_-]*$/.test(host) || isPrivateNumber(host);
}

/** What people type, such as "192.168.1.5:1234" or "https://box.net.ts.net/v1", as the one way an address is written here. */
function tidyAddress(typed) {
  let text = String(typed ?? '').trim();
  if (!text.includes('://')) text = `http://${text}`;
  let url;
  try { url = new URL(text); } catch { throw fail(NO_ADDRESS); }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) throw fail(NO_ADDRESS);
  url.search = ''; url.hash = '';
  if (url.hostname.toLowerCase() === 'localhost') url.hostname = '127.0.0.1';
  if (!isPrivate(url.href)) throw fail(NOT_PRIVATE);
  const route = url.pathname.replace(/\/+$/, '') || '/v1';
  return `${url.protocol}//${url.host}${route}`.toLowerCase();
}

const isText = value => typeof value === 'string';
/** Only what this file could have written itself. A record somebody changed by hand to a public address is left out. */
function readable(value) {
  const servers = (Array.isArray(value?.servers) ? value.servers : [])
    .filter(server => isText(server?.url) && isText(server.name) && isPrivate(server.url))
    .map(({ url, name, from }) => ({ url, name, from: from === 'tailscale' ? 'tailscale' : 'added' }));
  const keys = Object.fromEntries(Object.entries(value?.keys && typeof value.keys === 'object' ? value.keys : {}).filter(([, key]) => isText(key)));
  return { servers, removed: (Array.isArray(value?.removed) ? value.removed : []).filter(isText), keys };
}

class ServerList {
  #file; #safeStorage; #here; #content = null;
  #lines = new Lines();
  /** Keys that were unwrapped since the start. */
  #opened = new Map();

  /** `safeStorage()`: Electron's, asked for only when a key is at hand. `here()`: the address of this computer's LM Studio. */
  constructor({ folder, safeStorage, here }) { this.#file = path.join(folder, FILE); this.#safeStorage = safeStorage; this.#here = here; }

  async #read() {
    if (this.#content) return this.#content;
    let text;
    try { text = await fs.readFile(this.#file, 'utf8'); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return this.#content = readable(null);
    }
    try { return this.#content = readable(JSON.parse(text)); }
    catch {
      // kept under another name rather than written over
      await fs.rename(this.#file, this.#file.replace(/\.json$/, `-unreadable-${Date.now()}.json`));
      return this.#content = readable(null);
    }
  }

  /** `change` gets a copy. Nothing counts until it is on disk. */
  #change(change) {
    return this.#lines.run(FILE, async () => {
      const next = structuredClone(await this.#read());
      await change(next);
      await writeWhole(this.#file, JSON.stringify(next));
      this.#content = next;
    });
  }

  /** Every server, this computer first. No key is in it, only whether there is one. */
  async all() {
    const { servers, keys } = await this.#lines.run(FILE, () => this.#read());
    const here = { url: await this.#here(), name: 'LM Studio on this computer', from: 'here' };
    return [here, ...servers.filter(server => server.url !== here.url)].map(server => ({ ...server, hasKey: Object.hasOwn(keys, server.url) }));
  }

  /** The server with its key, for a request. `locked`: a key is saved and could not be read. */
  async forRequest(url) {
    const server = (await this.all()).find(one => one.url === url);
    if (!server || !isPrivate(server.url)) throw because('unreached', fail("That model's server is no longer in your list. Look under Models."));
    if (!server.hasKey) return { ...server, key: null, locked: false };
    const key = this.#opened.get(url) ?? await this.#open(this.#content.keys[url]);
    if (key) this.#opened.set(url, key);
    return { ...server, key, locked: key === null };
  }

  async #open(wrapped) {
    try { return (await this.#safeStorage().decryptStringAsync(Buffer.from(wrapped, 'base64'))).result || null; }
    catch (error) { console.error('[mrgoose] a saved key of a model server could not be read:', error.code ?? error.name); return null; }
  }

  async #wrap(key) {
    const storage = this.#safeStorage();
    // without it the key would lie on the disk for everybody to read
    if (!await storage?.isAsyncEncryptionAvailable()) throw fail("The key could not be saved, because this computer's protected storage is not available.");
    try { return (await storage.encryptStringAsync(key)).toString('base64'); }
    catch { throw fail("The key could not be saved in this computer's protected storage."); }
  }

  #tidyKey(key) {
    const text = isText(key) ? key.trim() : '';
    // it goes into a header, where a line break would begin another one
    if (text.length > LONGEST_KEY || /[^\x21-\x7e]/.test(text)) throw fail('That does not look like a key.');
    return text;
  }

  async add({ url: typed, name, key } = {}, from = 'added') {
    const url = tidyAddress(typed), text = this.#tidyKey(key);
    if ((await this.all()).some(server => server.url === url)) throw fail('That server is already in the list.');
    const wrapped = text ? await this.#wrap(text) : null;
    await this.#change(content => {
      if (content.servers.some(server => server.url === url)) throw fail('That server is already in the list.');
      content.servers.push({ url, name: (isText(name) && name.trim().slice(0, LONGEST_NAME)) || new URL(url).hostname, from });
      content.removed = content.removed.filter(one => one !== url);
      if (wrapped) content.keys[url] = wrapped;
    });
    if (text) this.#opened.set(url, text);
  }

  async remove(url) {
    await this.#change(content => {
      if (!content.servers.some(server => server.url === url)) throw fail('Only a server that was added can be removed.');
      content.servers = content.servers.filter(server => server.url !== url);
      delete content.keys[url];
      if (!content.removed.includes(url)) content.removed.push(url);
    });
    this.#opened.delete(url);
  }

  /** An empty key takes the saved one away. */
  async setKey(url, key) {
    if (!(await this.all()).some(server => server.url === url)) throw fail('That server is not in the list any more.');
    const text = this.#tidyKey(key), wrapped = text ? await this.#wrap(text) : null;
    await this.#change(content => { if (wrapped) content.keys[url] = wrapped; else delete content.keys[url]; });
    if (text) this.#opened.set(url, text); else this.#opened.delete(url);
  }

  /** Was it taken off the list by the operator? */
  async wasRemoved(url) { return (await this.#lines.run(FILE, () => this.#read())).removed.includes(url); }

  idle() { return this.#lines.idle(); }
}

module.exports = { ServerList, isPrivate, isPrivateNumber, tidyAddress };
