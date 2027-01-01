'use strict';
/*
 * Author: Claude Opus 5.6; the end of a failed answer says why nothing came, by Claude Mythos 5.2
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: Everything the Swan layout does with models: the servers and their models, and one answer from a line of up to three.
 *          The first in line is asked; the next only when the one before failed before its first word, so two models never mix
 *          in one answer. There are three kinds of route: Claude Code by subscription, a server from the own list, and OpenCode for
 *          what it offers without a bill for each word. Every other one is refused and there is no usual one. Answers ModelsBridge of bridge.ts. Ported from Answering.swift.
 *          When a line of one model fails before its first word, the `end` part also says why nothing came, as `cause`: "unreached"
 *          when nobody was there, "empty" when somebody was and said nothing. With more than one model in line it says neither.
 * SRP/DRY check: Pass - the pieces are server-list, server-models, server-answer, own-computers, claude-plain, opencode-plain and pictures. MrGoose's own
 *          paid routes are in other files and are not used here.
 */
const { causeOf } = require('./model-cause.cjs');
const { fail, toProblem } = require('./problem.cjs');
const { ServerList, tidyAddress } = require('./server-list.cjs');
const { Loader, modelsOn, isServer } = require('./server-models.cjs');
const { answerFrom } = require('./server-answer.cjs');
const { OwnComputers } = require('./own-computers.cjs');
const { ClaudePlain } = require('./claude-plain.cjs');
const { OpenCodePlain } = require('./opencode-plain.cjs');
const { OpenCodeService } = require('./opencode-service.cjs');
const { Pictures } = require('./pictures.cjs');

const REQUEST = /^[0-9a-f-]{36}$/i;
const THINKING = new Set(['automatic', 'off', 'low', 'medium', 'high']);
/** The usual ports of the four common model servers. */
const PORTS = [[1234, 'LM Studio'], [11434, 'Ollama'], [8080, 'llama.cpp'], [8000, 'vLLM']];
const NOBODY = 'Pick a model under Models first.';
const UNCLEAR = 'That question could not be read, so nothing was asked.';

const isText = value => typeof value === 'string';
const isPicture = picture => isText(picture?.file) && isText(picture.name);
const kept = value => (value === undefined ? {} : value);

/** The question as this file goes on with it. Whatever the page sent, only these fields get further. */
function checked({ requestId, line, messages, thinking, sampling } = {}) {
  if (!isText(requestId) || !REQUEST.test(requestId)) throw fail(UNCLEAR);
  if (!Array.isArray(line) || !line.length) throw fail(NOBODY);
  if (line.length > 3 || !THINKING.has(thinking)) throw fail(UNCLEAR);
  const choices = line.map(choice => {
    if (![choice?.model, choice?.name, choice?.source].every(isText) || !choice.model) throw fail(UNCLEAR);
    const { kind, url, provider } = choice.route ?? {}, { model, name, source } = choice;
    if (kind === 'claude') return { route: { kind }, model, name, source };
    if (kind === 'server' && isText(url)) return { route: { kind, url }, model, name, source };
    if (kind === 'openCode' && isText(provider) && provider) return { route: { kind, provider }, model, name, source };
    throw fail('That is neither Claude Code, OpenCode nor a server of your own, so nothing was asked.');
  });
  if (!Array.isArray(messages) || !messages.length || messages.at(-1)?.role !== 'user') throw fail(UNCLEAR);
  const turns = messages.map(message => {
    const pictures = message?.pictures ?? [];
    if (!['user', 'assistant'].includes(message?.role) || !isText(message.text) || !Array.isArray(pictures) || !pictures.every(isPicture)) throw fail(UNCLEAR);
    return { role: message.role, text: message.text, pictures: pictures.map(({ file, name }) => ({ file, name })) };
  });
  const within = (value, least, most) => Math.min(Math.max(value, least), most);
  if (sampling !== undefined && ![sampling?.temperature, sampling?.topP].every(Number.isFinite)) throw fail(UNCLEAR);
  return { requestId, line: choices, messages: turns, thinking, ...kept(sampling && { sampling: { temperature: within(sampling.temperature, 0, 2), topP: within(sampling.topP, 0.01, 1) } }) };
}

class Models {
  #servers; #computers; #claude; #openCode; #pictures; #emit;
  #loader = new Loader();
  #answers = new Map();
  /** The same answers as promises, for the end of the app. */
  #runs = new Set();
  /** Who waits for a load, by server and model. */
  #waits = new Map();

  constructor({ servers, computers, claude, openCode, pictures, emit }) { this.#servers = servers; this.#computers = computers; this.#claude = claude; this.#openCode = openCode; this.#pictures = pictures; this.#emit = emit; }

  claude() { return this.#claude.state(); }
  openCode() { return this.#openCode.state(); }
  startOpenCode() { return this.#openCode.start(); }

  async servers() { return { servers: await this.#servers.all() }; }
  async add(request) { await this.#servers.add(request); return this.servers(); }
  async remove({ url } = {}) { await this.#servers.remove(url); return this.servers(); }
  async setKey({ url, key } = {}) { await this.#servers.setKey(url, key); return this.servers(); }

  /** A server that is off or refuses is a value. */
  async look({ url } = {}) {
    const server = await this.#servers.forRequest(url);
    try { return { state: 'on', models: await modelsOn(server) }; }
    catch (error) {
      if (!error?.problem) throw error;
      if (error.isOff) {
        const canStart = server.from === 'here' && await this.#computers.canStart();
        const reason = server.from !== 'here' ? 'Not answering. It may be off, or want a key.' : canStart ? 'The server is off.' : 'LM Studio was not found. Install it, or add another server below.';
        return { state: 'off', reason, canStart };
      }
      if (server.locked) return { state: 'refused', reason: 'Windows did not hand over the saved key. Enter it again under Options.', wantsKey: true };
      return { state: 'refused', reason: `${error.problem} If it wants a key, add one under Options.`, wantsKey: error.status === 401 || error.status === 403 };
    }
  }

  async load({ url, model } = {}) {
    if (!isText(model)) throw fail(UNCLEAR);
    const server = await this.#servers.forRequest(url), job = `${url}|${model}`, wait = new AbortController();
    const waiting = this.#waits.get(job) ?? new Set();
    this.#waits.set(job, waiting.add(wait));
    try { await this.#loader.ready(server, model, { signal: wait.signal }); }
    catch (error) {
      if (wait.signal.aborted) throw fail('Stopped waiting for it.', 'cancelled');
      throw error?.problem ? fail(`${model}: ${error.problem}`) : error;
    } finally { waiting.delete(wait); if (!waiting.size) this.#waits.delete(job); }
    return this.look({ url });
  }

  stopLoading({ url, model } = {}) {
    for (const wait of this.#waits.get(`${url}|${model}`) ?? []) wait.abort();
    return { done: true };
  }

  async unload({ url, instance } = {}) {
    const server = await this.#servers.forRequest(url);
    try { await this.#loader.unload(server, instance); }
    catch (error) { throw error?.problem ? fail(`${instance}: ${error.problem}`) : error; }
    return this.look({ url });
  }

  async start() {
    await this.#computers.startStudio();
    return this.look({ url: await this.#computers.here() });
  }

  async network() { return { computers: await this.#computers.list() }; }

  /** One small question to each of the four usual ports of one of the operator's own computers. */
  async searchComputer({ address, byHand } = {}) {
    const computer = (await this.#computers.list()).find(one => one.address === address);
    if (!computer) throw fail('That computer is not on your Tailscale network any more.');
    const found = (await Promise.all(PORTS.map(async ([port, kind]) => {
      const server = { url: tidyAddress(`http://${computer.address}:${port}/v1`), name: `${kind} on ${computer.name}`, key: null };
      return await isServer(server) ? { ...server, port } : null;
    }))).filter(Boolean).sort((one, other) => one.name.localeCompare(other.name));
    // one that was added by its Tailscale name is the same server under another address
    const name = computer.name.toLowerCase(), known = new Set((await this.#servers.all()).map(server => new URL(server.url))
      .filter(({ hostname }) => hostname === computer.address || hostname === name || (hostname.startsWith(`${name}.`) && hostname.endsWith('.ts.net')))
      .map(url => Number(url.port)));
    for (const server of found) {
      if (known.has(server.port) || (byHand !== true && await this.#servers.wasRemoved(server.url))) continue;
      await this.#servers.add(server, 'tailscale');
    }
    return { found: found.length, ...await this.servers() };
  }

  // ── asking ──

  /** Answers at once; the parts follow, and one `end` in every case. */
  ask(question) {
    const request = checked(question);
    if (this.#answers.has(request.requestId)) throw fail('That question is being answered already.');
    const stop = new AbortController();
    this.#answers.set(request.requestId, stop);
    setImmediate(() => {
      const run = this.#run(request, stop.signal).finally(() => { this.#answers.delete(request.requestId); this.#runs.delete(run); });
      this.#runs.add(run);
    });
    return { done: true };
  }

  stop({ requestId } = {}) { this.#answers.get(requestId)?.abort(); return { done: true }; }

  /** The layout is off or its page went away: nobody would see an answer any more. */
  stopAll() {
    for (const stop of this.#answers.values()) stop.abort();
    this.#loader.stopAll();
  }

  /** Resolves when no answer is under way. */
  async idle() { await Promise.allSettled([...this.#runs]); }

  async #run({ requestId, line, messages, thinking, sampling }, signal) {
    const say = part => this.#emit({ requestId, part });
    const problems = [];
    let end, cause;
    for (const model of line) {
      let hasWords = false, wasThere = false;
      // it is there also when it only has to load the model, which can take long
      const there = () => { wasThere = true; };
      say({ type: 'speaker', model, byFallback: problems.length > 0, ...kept(problems.length ? { passedOver: problems.at(-1) } : undefined) });
      try {
        const pass = part => { if (signal.aborted) return; hasWords ||= part.type !== 'speed'; say(part); };
        const { sampled } = await this.#askOne(model, { messages, thinking, sampling, signal, say: pass, there, loading: () => { there(); say({ type: 'loading', model }); } });
        end = { outcome: 'complete', sampled };
        break;
      } catch (error) {
        if (signal.aborted) { end = { outcome: 'stopped', sampled: false }; break; }
        const { problem } = toProblem(error, 'swan:models:ask');
        // once a model has begun nobody takes over
        if (hasWords) { end = { outcome: 'failed', problem, sampled: false }; break; }
        cause = causeOf(error, { wasThere });
        problems.push(line.length === 1 ? problem : `${model.name} (${model.source}): ${problem.slice(0, 200)}`);
      }
    }
    if (signal.aborted) end = { outcome: 'stopped', sampled: false };
    // why nothing came is only said for a line of one: with several, the reasons differ and the sentence names each
    const why = line.length === 1 && cause ? { cause } : {};
    say({ type: 'end', ...(end ?? { outcome: 'failed', problem: [...(line.length === 1 ? [] : ['No model could answer.']), ...problems].join('\n'), ...why, sampled: false }) });
  }

  async #askOne({ route, model }, { messages, thinking, sampling, signal, say, loading, there }) {
    if (route.kind === 'claude') {
      await this.#claude.answer({ model, messages, thinking, signal, say });
      return { sampled: false };
    }
    if (route.kind === 'openCode') {
      await this.#openCode.answer({ provider: route.provider, model, messages, thinking, signal, say });
      return { sampled: false };
    }
    const server = await this.#servers.forRequest(route.url);
    const { copy, levels } = await this.#loader.ready(server, model, { signal, loading });
    there();
    return answerFrom(server, { model: copy, levels, messages, thinking, sampling, signal, say, pictureAddress: file => this.#pictures.address(file) });
  }
}

function register({ handle, emit, folder, whenOff, beforeQuit, claude }) {
  const computers = new OwnComputers();
  const servers = new ServerList({ folder, safeStorage: () => require('electron').safeStorage, here: () => computers.here() });
  const pictures = new Pictures({ folder });
  const openCode = new OpenCodePlain({ service: new OpenCodeService({ invocation: (file, args) => claude.invocation(file, args) }), pictureAddress: file => pictures.address(file) });
  const models = new Models({ servers, computers, claude: new ClaudePlain({ bridge: claude, folder }), openCode, pictures, emit: value => emit('models', 'part', value) });
  whenOff(() => models.stopAll());
  beforeQuit(async () => {
    models.stopAll();
    // an answer that was just stopped only then begins to clear up after itself
    await new Promise(resolve => setImmediate(resolve));
    await Promise.all([servers.idle(), models.idle(), openCode.idle()]);
    await openCode.idle();
  });
  for (const name of ['claude', 'openCode', 'startOpenCode', 'servers', 'add', 'remove', 'setKey', 'look', 'load', 'stopLoading', 'unload', 'start', 'network', 'searchComputer', 'ask', 'stop'])
    handle('models', name, request => models[name](request));
}

module.exports = { register, Models };
