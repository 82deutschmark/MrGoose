'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What models a server has, loaded or only on disk, with their sizes and thinking levels, and loading and unloading in
 *          LM Studio. Knows LM Studio, Ollama, llama.cpp and every other server with the common list. Ported from
 *          LMStudio.swift and the listing half of LocalModels.swift.
 * SRP/DRY check: Pass - requests go through server-calls.cjs; asking a model is server-answer.cjs.
 */
const { fail } = require('./problem.cjs');
const { ask, open, worked } = require('./server-calls.cjs');

const LOOK = 5, LOAD = 900, UNLOAD = 60, PROBE = 3;
const list = value => (Array.isArray(value) ? value : []);
const isText = value => typeof value === 'string' && value !== '';

/** Of the levels a server names. A model that can only be switched on or off gets off and high, which LM Studio and Ollama take for "on". */
function levelsFrom(names) {
  if (names.length < 2) return [];   // one choice is no choice
  const named = ['low', 'medium', 'high'].filter(level => names.includes(level));
  return [...(names.includes('off') || names.includes('none') ? ['off'] : []), ...(!named.length && names.includes('on') ? ['high'] : named)];
}

/** One setting serves all models, which may not have the same levels. A level a server does not know can be refused. */
function fitted(thinking, levels) {
  if (thinking === 'automatic' || !levels.length || levels.includes(thinking)) return thinking;
  return thinking === 'off' ? 'automatic' : levels.find(level => level !== 'off') ?? 'automatic';
}

/** Such as "4.68 GB", in thousands as files are counted. */
function sizeText(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  const units = ['bytes', 'KB', 'MB', 'GB', 'TB'];
  let at = 0, size = bytes;
  while (size >= 1000 && at < units.length - 1) { size /= 1000; at++; }
  return `${Number(size.toFixed(at < 2 ? 0 : at === 2 ? 1 : 2))} ${units[at]}`;
}
const detailOf = (parameters, quantization, bytes) => [parameters, quantization, sizeText(bytes)].filter(isText).join(', ');

// ── LM Studio ──

function studioModels(reply) {
  if (!Array.isArray(reply?.models)) throw fail('That is not LM Studio.');
  const found = [];
  for (const model of reply.models) {
    if (!isText(model?.key) || ['embedding', 'decision'].includes(model.type)) continue;   // these cannot chat
    const one = {
      key: model.key, name: isText(model.display_name) ? model.display_name : model.key, detail: detailOf(model.params_string, model.quantization?.name, model.size_bytes),
      copies: list(model.loaded_instances).map(copy => copy?.id).filter(isText), levels: levelsFrom(list(model.capabilities?.reasoning?.allowed_options)),
    };
    // Two downloads of one model can share a key, and everything here asks by key. The loaded one speaks for both.
    const at = found.findIndex(other => other.key === one.key);
    if (at < 0) { found.push(one); continue; }
    const [first, other] = !found[at].copies.length && one.copies.length ? [one, found[at]] : [found[at], one];
    found[at] = { ...first, copies: [...new Set([...first.copies, ...other.copies])] };
  }
  return found.sort((one, other) => (one.copies.length ? 0 : 1) - (other.copies.length ? 0 : 1) || one.name.localeCompare(other.name));
}

/** Null when the server is not LM Studio. Throws only when nobody answers. */
async function studio(server, signal) {
  try { return studioModels(await ask(server, '/api/v1/models', { seconds: LOOK, signal })); }
  catch (error) { if (error.isOff) throw error; return null; }
}

/** The loaded copy to ask. A copy can have a name of its own, and asking by the key would load a second one. */
const copyFor = (model, name) => model.copies.includes(name) ? name : model.copies[0];
const called = name => model => model.key === name || model.copies.includes(name);

/** Loads under way, by server and model. A question and the Load button must not load the same model twice. */
class Loader {
  #loads = new Map();
  #off = new AbortController();

  /**
   * What to ask for, and the model's levels. Loads it first when it is only on disk in LM Studio; other servers do that by
   * themselves. `loading` is called when it has to be loaded. When `signal` stops the wait, the load goes on.
   */
  async ready(server, name, { signal, loading }) {
    const model = (await studio(server, signal))?.find(called(name));
    if (!model) return { copy: name, levels: [] };
    const copy = copyFor(model, name);
    if (copy) return { copy, levels: model.levels };
    loading?.();
    const job = `${server.url}|${model.key}`;
    if (!this.#loads.has(job)) this.#loads.set(job, this.#load(server, model).finally(() => this.#loads.delete(job)));
    return { copy: await unless(signal, this.#loads.get(job)), levels: model.levels };
  }

  /** With the settings saved for that model in LM Studio. */
  async #load(server, model) {
    const { signal } = this.#off;
    const now = (await studio(server, signal))?.find(called(model.key));
    if (now?.copies.length) return now.copies[0];
    const reply = await ask(server, '/api/v1/models/load', { body: { model: model.key }, seconds: LOAD, signal });
    return isText(reply?.instance_id) ? reply.instance_id : model.key;
  }

  /** All copies of the model that has this one. */
  async unload(server, instance) {
    const model = (await studio(server))?.find(one => one.copies.includes(instance));
    if (!model) throw fail('That model is not loaded any more.');
    for (const copy of model.copies) await ask(server, '/api/v1/models/unload', { body: { instance_id: copy }, seconds: UNLOAD });
  }

  /** When the layout goes off nobody waits any more. */
  stopAll() { this.#off.abort(); this.#off = new AbortController(); }
}

/** `work`, or a `cancelled` problem as soon as the signal says so. */
function unless(signal, work) {
  if (!signal) return work;
  return new Promise((resolve, reject) => {
    const stop = () => reject(fail('Stopped waiting for it.', 'cancelled'));
    if (signal.aborted) return stop();
    signal.addEventListener('abort', stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}

// ── every other server ──

/** Extra facts are worth one small question, never an error. */
const tell = (server, route, body) => ask(server, route, { body, seconds: LOOK }).catch(() => undefined);

async function ollama(server, names, running) {
  const disk = list((await tell(server, '/api/tags'))?.models), loaded = new Set(running.map(model => model?.name));
  return Promise.all(names.map(async name => {
    const values = list((await tell(server, '/api/show', { model: name }))?.thinking?.values);
    const facts = disk.find(model => model?.name === name);
    return {
      id: name, name, detail: detailOf(facts?.details?.parameter_size, facts?.details?.quantization_level, facts?.size), loaded: loaded.has(name),
      // it mixes true and false with level names
      thinking: levelsFrom(values.map(value => value === true ? 'on' : value === false ? 'off' : value)), canLoad: false,
    };
  }));
}

async function common(server, item) {
  const status = item.status?.value, loaded = isText(status) ? ['loaded', 'sleeping'].includes(status) : null;
  let thinking = [];
  if (loaded !== false && item.owned_by === 'llamacpp') {
    // asking about a model would otherwise load it
    const properties = await tell(server, `/props${status === undefined ? '' : `?autoload=false&model=${encodeURIComponent(item.id)}`}`);
    const levels = list(properties?.chat_template_caps?.reasoning_effort_levels);
    thinking = levels.length ? levelsFrom(['none', ...levels]) : [];   // llama.cpp can always turn thinking off
  }
  return { id: item.id, name: item.id, detail: '', loaded, thinking, canLoad: false };
}

/** Everything a server has, as ServerModel of the contract: what is ready first. */
async function modelsOn(server) {
  const own = await studio(server);
  if (own) return own.map(model => ({ id: model.key, name: model.name, detail: model.detail, loaded: model.copies.length > 0, ...(model.copies.length ? { instance: model.copies[0] } : {}), thinking: model.levels, canLoad: true }));
  const reply = await ask(server, 'models', { seconds: LOOK });
  // Ollama sends null when it has none
  if (!reply || (reply.data !== null && !Array.isArray(reply.data))) throw fail('Something answers there, but not with a list of models.');
  const items = list(reply.data).filter(item => isText(item?.id) && !/embed/i.test(item.id));   // these cannot chat
  const running = await tell(server, '/api/ps');
  const models = Array.isArray(running?.models) ? await ollama(server, items.map(item => item.id), running.models) : await Promise.all(items.map(item => common(server, item)));
  return [...models.filter(model => model.loaded !== false), ...models.filter(model => model.loaded === false)];
}

/** True when a model server is there, even if it wants a key first. For looking on another computer. */
async function isServer(server) {
  try {
    const response = await open(server, 'models', { seconds: PROBE });
    let size = 0;
    const parts = [];
    for await (const part of response) { parts.push(part); size += part.length; if (size > 5_000_000) return false; }
    const reply = JSON.parse(Buffer.concat(parts).toString('utf8'));
    if (response.statusCode === 401) return isText(reply?.error) || isText(reply?.error?.message);
    return worked(response) && (reply?.data === null || Array.isArray(reply?.data));
  } catch { return false; }
}

module.exports = { Loader, modelsOn, isServer, fitted, levelsFrom, sizeText, studioModels };
