'use strict';
/*
 * Author: Claude Opus 5.6; an empty reply says that it was one, by Claude Mythos 5.2
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: OpenCode as an assistant in the Swan layout: which of its models are offered, and one plain question to one of them. OpenCode
 *          can hold sign-ins that bill each word, so only three kinds are offered: the models of the OpenCode Go plan, OpenCode's own
 *          free ones, and servers on the operator's own computers. That is checked again right before each question. A question gets a
 *          session of its own, in an empty folder, with every tool refused, and the session is deleted afterwards.
 * SRP/DRY check: Pass - ported from OpenCodeRun.swift. Single calls are opencode-service.cjs, the chat as one text is claude-plain.cjs, what
 *          counts as an own computer is server-list.cjs.
 */
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { promptFrom } = require('./claude-plain.cjs');
const { because } = require('./model-cause.cjs');
const { fail } = require('./problem.cjs');
const { isPrivate } = require('./server-list.cjs');

/** OpenCode's names for its plan with a fixed price and for its own service that bills by use. */
const PLAN = 'opencode-go', BY_USE = 'opencode';
const LONGEST = 200_000, MINUTES = 10;
/** How often in a row OpenCode may fail to say how it is doing, and how long a run may be neither working nor done. */
const PATIENCE = 5, IDLE_MS = 10_000, LOOK_EVERY = 400;
const REFUSE_ALL = [{ action: '*', resource: '*', effect: 'deny' }];
const NOT_OFFERED = 'OpenCode does not offer that model through your plan, for free or on your own machines now, so nothing was asked.';
const NO_PICTURES = 'This OpenCode model takes text only. Pick another one, or take the pictures out.';

/** Which of the model's own levels stands for the one that was asked for, best first. */
const NEAREST = {
  off: ['none', 'minimal', 'low'],
  low: ['low', 'minimal', 'medium', 'high'],
  medium: ['medium', 'high', 'low'],
  high: ['high', 'xhigh', 'max', 'medium'],
};

const isText = value => typeof value === 'string' && value !== '';
const idsOf = model => (Array.isArray(model.variants) ? model.variants : []).map(variant => variant?.id).filter(isText);

/** Undefined when the model has nothing that fits. Then nothing is sent and the model decides. */
function variantFor(thinking, ids) { return NEAREST[thinking]?.find(id => ids.includes(id)); }
/** The levels a menu can offer for it. */
function levelsFrom(ids) { return [...(ids.includes('none') ? ['off'] : []), ...['low', 'medium', 'high'].filter(level => ids.includes(level))]; }

/** Why asking it adds nothing to a bill, or null when it could. A price that is not given is not taken for free. */
function reasonFor(model, provider) {
  if (model.providerID === PLAN) return 'plan';
  const prices = Array.isArray(model.cost) ? model.cost : [];
  if (model.providerID === BY_USE) return prices.length && prices.every(price => price?.input === 0 && price?.output === 0) ? 'free' : null;
  const address = model.settings?.baseURL ?? provider?.settings?.baseURL;
  return isText(address) && isPrivate(address) ? 'own' : null;
}

/** What is offered of OpenCode's lists, and how many chat models are not because they could cost money. */
function offeredFrom(models, providers) {
  const known = new Map(providers.map(provider => [provider?.id, provider])), offered = [];
  let leftOut = 0;
  for (const model of models) {
    if (!model?.enabled || !isText(model.id) || !isText(model.providerID)) continue;
    if (model.capabilities?.output && !model.capabilities.output.includes('text')) continue;
    const provider = known.get(model.providerID), why = reasonFor(model, provider), ids = idsOf(model);
    if (!why) { leftOut += 1; continue; }
    offered.push({ id: model.id, provider: model.providerID, name: isText(model.name) ? model.name : model.id, source: isText(provider?.name) ? provider.name : model.providerID,
      why, thinking: levelsFrom(ids), pictures: !!model.capabilities?.input?.includes('image'), variants: ids });
  }
  const order = ['plan', 'free', 'own'];
  offered.sort((one, other) => order.indexOf(one.why) - order.indexOf(other.why) || one.source.localeCompare(other.source) || one.name.localeCompare(other.name));
  return { offered, leftOut };
}

/** What OpenCode wrote since the prompt, from its messages oldest first. */
function turnFrom(messages) {
  const replies = messages.filter(message => message?.type === 'assistant'), idle = messages.find(message => message?.type === 'idle');
  const joined = type => replies.map(({ content }) => (Array.isArray(content) ? content : []).filter(part => part?.type === type && isText(part.text)).map(part => part.text).join('\n\n')).filter(Boolean).join('\n\n');
  const failure = idle?.outcome === 'failed' ? idle.error?.message || 'OpenCode could not finish.' : idle?.outcome === 'interrupted' ? 'OpenCode was interrupted.' : null;
  return { text: joined('text'), thinking: joined('reasoning'), isFinished: !!idle, failure: failure ?? (idle ? replies.map(reply => reply.error?.message).find(isText) ?? null : null) };
}

/**
 * Says only what is new, because each look gives the whole text again. When OpenCode tried again and wrote something else, what was said
 * cannot be taken back, so the new text follows once it is whole.
 */
function speaker(type, say) {
  let said = '';
  return (whole, isFinished) => {
    if (whole === said) return;
    if (whole.startsWith(said)) say({ type, text: whole.slice(said.length) });
    else if (isFinished && whole) say({ type, text: `\n\n${whole}` });
    else return;
    said = whole;
  };
}

const pause = (ms, signal) => new Promise(resolve => {
  if (signal?.aborted) { resolve(); return; }
  const finish = () => { clearTimeout(timer); signal?.removeEventListener('abort', finish); resolve(); };
  const timer = setTimeout(finish, ms);
  signal?.addEventListener('abort', finish, { once: true });
});

class OpenCodePlain {
  #service; #pictureAddress; #folder;
  /** Sessions that are being stopped and deleted. The app waits for them before it quits. */
  #tidying = new Set();

  /** `folder`: always the same one, because OpenCode keeps something in memory for each it has seen. It is outside every project, so no
   *  project's instructions are picked up. */
  constructor({ service, pictureAddress, folder = path.join(os.tmpdir(), 'mrgoose-opencode') }) { this.#service = service; this.#pictureAddress = pictureAddress; this.#folder = folder; }

  /** OpenCodeState of the contract. No model is asked. */
  async state() {
    try {
      const version = await this.#service.version(), { offered, leftOut } = await this.#look();
      return { state: 'ready', version, models: offered.map(({ variants, ...model }) => model), leftOut };
    } catch (error) {
      if (!error?.isOff) throw error;
      return { state: 'off', canStart: await this.#service.canStart() };
    }
  }

  async start() {
    await this.#service.start();
    return this.state();
  }

  async #look(signal) {
    await fs.mkdir(this.#folder, { recursive: true });
    const where = `?location%5Bdirectory%5D=${encodeURIComponent(this.#folder)}`, list = async name => {
      const answer = await this.#service.call('GET', `/api/${name}${where}`, { signal });
      return Array.isArray(answer?.data) ? answer.data : [];
    };
    // A folder OpenCode has not seen since it started has no models until its plugins are there. OpenCode's own command waits the same way.
    for (let tries = 0; tries < 50 && !(await list('plugin')).length && !signal?.aborted; tries += 1) await pause(100, signal);
    const [models, providers] = await Promise.all([list('model'), list('provider')]);
    return offeredFrom(models, providers);
  }

  /** The model as OpenCode has it now, or a problem. Nothing is asked of one that could cost money, whatever the page says. */
  async #offered(provider, model, signal) {
    for (let tries = 0; tries < 2; tries += 1) {
      const found = (await this.#look(signal)).offered.find(one => one.provider === provider && one.id === model);
      if (found) return found;
      await pause(1000, signal);
      if (signal?.aborted) throw fail('Stopped', 'cancelled');
    }
    throw fail(NOT_OFFERED);
  }

  /** One answer, with `say` getting { type: 'text' | 'thinking', text }. Resolves when it is complete, throws a problem when it is not. */
  async answer({ provider, model, messages, thinking, signal, say }) {
    const found = await this.#offered(provider, model, signal), pictures = messages.at(-1).pictures ?? [];
    if (pictures.length && !found.pictures) throw fail(NO_PICTURES);
    // The last question's pictures go along; those of earlier ones are only named. One without words keeps the names, or it would be empty.
    const last = messages.at(-1).text ? { ...messages.at(-1), pictures: [] } : messages.at(-1);
    const prompt = promptFrom([...messages.slice(0, -1), last]);
    if (prompt.length > LONGEST) throw fail('This chat is too long for OpenCode. Start a new one.');
    const files = await Promise.all(pictures.map(async ({ file, name }) => {
      const uri = await this.#pictureAddress(file);
      if (!uri) throw fail(`${name} is not there any more. Take it out and send again.`);
      return { uri, name };
    }));
    if (signal?.aborted) throw fail('Stopped', 'cancelled');

    // Without the signal: cut off half way, it could leave a session whose name nobody knows.
    const variant = variantFor(thinking, found.variants);
    const created = await this.#service.call('POST', '/api/session', { body: {
      title: 'MrGoose chat', agent: 'plan', model: { id: found.id, providerID: found.provider, ...(variant ? { variant } : {}) },
      location: { directory: this.#folder }, permissions: REFUSE_ALL,
    } });
    const session = created?.data?.id;
    if (!isText(session)) throw fail('OpenCode did not open a chat.');
    let isFinished = false;
    try {
      if (signal?.aborted) throw fail('Stopped', 'cancelled');
      const queued = await this.#service.call('POST', `/api/session/${encodeURIComponent(session)}/prompt`, { body: { text: prompt, ...(files.length ? { files } : {}) } });
      if (!isText(queued?.data?.id)) throw fail('OpenCode did not take the question.');
      const { text, failure } = await this.#follow(session, queued.data.id, signal, say);
      isFinished = true;
      if (failure) throw fail(`OpenCode did not answer. ${failure.slice(0, 600)}`);
      if (!text.trim()) throw because('empty', fail('OpenCode sent an empty reply.'));
    } finally { this.#tidy(session, !isFinished); }
  }

  /** Looks again and again until OpenCode is done with the prompt. */
  async #follow(session, prompt, signal, say) {
    const text = speaker('text', say), thinking = speaker('thinking', say), route = `/api/session/${encodeURIComponent(session)}`;
    const began = performance.now();
    let lastWorking = began, misses = 0;
    for (;;) {
      const asked = performance.now();
      if (asked - began > MINUTES * 60_000) throw fail(`OpenCode took longer than ${MINUTES} minutes.`);
      try {
        // first who is working, then what is written: the other way round, a run that ends in between would look stuck
        const active = await this.#service.call('GET', '/api/session/active', { signal }), turn = turnFrom(await this.#since(route, prompt, signal));
        thinking(turn.thinking, turn.isFinished);
        text(turn.text, turn.isFinished);
        if (turn.isFinished) return turn;
        misses = 0;
        if (active?.data && Object.hasOwn(active.data, session)) { lastWorking = performance.now(); await this.#refuse(route, signal); }
        else if (performance.now() - lastWorking > IDLE_MS) throw Object.assign(fail('OpenCode stopped before it was finished.'), { isFinal: true });
      } catch (error) {
        if (signal?.aborted) throw fail('Stopped', 'cancelled');
        // one slow answer is no reason to give up a long run
        misses += 1;
        if (error.isFinal || !error.problem || misses > PATIENCE) throw error;
      }
      // pictures come back with every look, so after a slow one it is left alone for longer
      await pause(Math.max(LOOK_EVERY, (performance.now() - asked) * 4), signal);
      if (signal?.aborted) throw fail('Stopped', 'cancelled');
    }
  }

  /** Everything after the prompt, oldest first. Empty while the prompt only waits its turn. */
  async #since(route, prompt, signal) {
    const recent = [];
    let query = 'order=desc&limit=100';
    for (;;) {
      const page = await this.#service.call('GET', `${route}/message?${query}`, { signal }), messages = Array.isArray(page?.data) ? page.data : [];
      const at = messages.findIndex(message => message?.id === prompt);
      if (at >= 0) return [...recent, ...messages.slice(0, at)].reverse();
      recent.push(...messages);
      if (!messages.length || !isText(page?.cursor?.next)) return [];
      query = `limit=100&cursor=${encodeURIComponent(page.cursor.next)}`;
    }
  }

  /** Everything is refused from the start, so nothing should ask. If something does, no is the only answer. */
  async #refuse(route, signal) {
    const [asks, forms] = await Promise.all(['permission', 'form'].map(name => this.#service.call('GET', `${route}/${name}`, { signal })));
    for (const ask of asks?.data ?? []) await this.#service.call('POST', `${route}/permission/${encodeURIComponent(ask.id)}/reply`, { body: { decision: 'reject' }, signal });
    if (forms?.data?.length) throw Object.assign(fail('OpenCode asked a question of its own instead of answering.'), { isFinal: true });
  }

  /** Stops the run if it may still be going, then deletes the session. Never holds an answer up and never fails it: one that will not go
   *  stays in OpenCode's own list, under its title. */
  #tidy(session, isRunning) {
    const route = `/api/session/${encodeURIComponent(session)}`;
    const work = (async () => {
      for (let tries = 0; isRunning && tries < 4; tries += 1) {
        // not running yet: the prompt may only just have been queued, so it is looked at again shortly
        const answer = await this.#service.call('POST', `${route}/interrupt`, { body: {} }).catch(() => ({ interrupted: true }));
        if (answer?.interrupted) break;
        await pause(500);
      }
      for (let tries = 0; tries < 3; tries += 1) {
        if (await this.#service.call('DELETE', route).then(() => true, error => error.status === 404 || !!error.isOff)) return;
        await pause(500);
      }
      console.error('[mrgoose] swan:models: a chat stayed in OpenCode\'s own list.');
    })().finally(() => this.#tidying.delete(work));
    this.#tidying.add(work);
  }

  /** Resolves when no session is left to delete. */
  async idle() { await Promise.allSettled([...this.#tidying]); }
}

module.exports = { OpenCodePlain, offeredFrom, reasonFor, turnFrom, speaker, variantFor, levelsFrom, NOT_OFFERED };
