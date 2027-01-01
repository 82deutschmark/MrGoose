'use strict';
/*
 * Author: Claude Opus 5.6; not installed counts as not reached, and a run that ends well without a word as empty, by Claude Mythos 5.2
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: A plain question to the operator's own Claude Code: no tools, no settings files, no saved session, no brief and no place
 *          in Chrome's queue. Only with a subscription sign-in, and without the variables that could lead to a paid account, so
 *          no question is ever billed by the word. Ported from SubscriptionTools.swift; rules in docs/swan-layout-contracts.md,
 *          section 11 point 3.
 * SRP/DRY check: Pass - finding, starting and ending the program and reading its stream are the existing bridge's (claude-bridge.cjs),
 *          which is not changed. Its own way of asking gives Claude tools, so it is not used here.
 */
const childProcess = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createParser } = require('../claude-bridge.cjs');
const { because } = require('./model-cause.cjs');
const { fail } = require('./problem.cjs');
const { standIn } = require('./server-answer.cjs');

const SYSTEM = 'You are a helpful assistant in a plain chat. You have no tools here.';
const MODEL = /^[a-z0-9][a-z0-9._-]{0,79}$/i;
/** There is no way to turn thinking off, so that goes out as the least. Automatic sends nothing. */
const EFFORTS = { off: 'low', low: 'low', medium: 'medium', high: 'high' };
const SUBSCRIPTIONS = new Set(['pro', 'max', 'team', 'enterprise']);
const LONGEST = 200_000, MINUTES = 10, CHECK_EVERY = 10 * 60_000, LONGEST_REASON = 600;
const DEFAULT = { id: 'default', name: 'Claude Code, your subscription' };
const NO_PICTURES = 'Claude Code gets text only here. Pick a model of your own, or take the pictures out.';
const SAID_NOTHING = 'It said nothing. Open it in a terminal once to check that you are signed in.';
const NOT_READY = {
  'not-installed': 'Claude Code is not installed.',
  'signed-out': 'You are not signed in to Claude Code.',
  'other-sign-in': 'Claude Code is not signed in with a subscription, so nothing was asked. Sign in with your Claude subscription first.',
};

/** Claude's environment without anything that names another account, another address or another provider. */
function cleanEnvironment(environment) {
  return Object.fromEntries(Object.entries(environment).filter(([name]) => !/^(ANTHROPIC_|CLAUDE_CODE_USE_|ELECTRON_RUN_AS_NODE$)/i.test(name)));
}

/** The whole chat as one text, because each run starts from nothing. A single question goes as it is. */
function promptFrom(messages) {
  const words = ({ text, pictures = [] }) => [...(text ? [text] : []), ...pictures.map(standIn)].join('\n\n');
  if (messages.length === 1 && messages[0].role === 'user') return words(messages[0]);
  const story = messages.map(message => `${message.role === 'user' ? 'User' : 'Assistant'}:\n${words(message)}`).join('\n\n');
  return `This is a conversation so far. Write the assistant's next reply to the last user message, and nothing else.\n\n${story}`;
}

/** Everything here is fixed or checked. The text of the chat never stands among the arguments. */
function argumentsFor({ model, thinking }) {
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--tools', '', '--strict-mcp-config',
    '--setting-sources', '', '--no-session-persistence', '--system-prompt', SYSTEM];
  if (model !== DEFAULT.id) args.push('--model', model);
  if (EFFORTS[thinking]) args.push('--effort', EFFORTS[thinking]);
  return args;
}

/**
 * What `auth status` says, as a state. The token of `claude setup-token` counts when it is in the environment: it can only be made with a
 * subscription (code.claude.com/docs/en/authentication). Of the other sign-ins only claude.ai with a named subscription counts: a key made by signing in to the
 * developer console can go by the same method, and it costs money. A word that is not known counts as another sign-in.
 */
function signInOf(info, failed, hasToken = false) {
  if (info?.loggedIn === false || info?.authMethod === 'none' || (failed && !info)) return 'signed-out';
  const isOwn = info?.apiProvider === undefined || info.apiProvider === 'firstParty';
  const isPaidUp = info?.authMethod === 'oauth_token' ? hasToken : info?.authMethod === 'claude.ai' && SUBSCRIPTIONS.has(String(info.subscriptionType).toLowerCase());
  return !failed && isOwn && isPaidUp ? 'ready' : 'other-sign-in';
}

class ClaudePlain {
  #bridge; #folder; #spawn; #execFile; #environment; #now; #checked = -Infinity;

  /** `bridge`: the app's Claude bridge. The rest is only given by the tests. */
  constructor({ bridge, folder, spawn = childProcess.spawn, execFile = childProcess.execFile, environment = process.env, now = () => performance.now() }) {
    this.#bridge = bridge; this.#folder = path.join(folder, 'claude-plain'); this.#spawn = spawn; this.#execFile = execFile; this.#now = now;
    this.#environment = () => cleanEnvironment(environment);
  }

  #run(file, args) {
    const how = this.#bridge.invocation(file, args);
    return new Promise(resolve => this.#execFile(how.command, how.args, { timeout: 15_000, windowsHide: true, env: this.#environment(), ...how.options },
      (error, output) => resolve({ failed: !!error, text: String(output ?? '') })));
  }

  /** The sign-in, asked in the same environment as the questions. */
  async #signIn(file) {
    const { failed, text } = await this.#run(file, ['auth', 'status']);
    let info = null;
    try { info = JSON.parse(text); } catch { /* an older version without this question: not known */ }
    const state = signInOf(info, failed, !!this.#environment().CLAUDE_CODE_OAUTH_TOKEN);
    this.#checked = state === 'ready' ? this.#now() : -Infinity;
    return state;
  }

  /** ClaudeState of the contract. No model is asked. */
  async state() {
    const file = this.#bridge.find();
    if (!file) return { state: 'not-installed' };
    const { failed, text } = await this.#run(file, ['--version']);
    if (failed && !text) return { state: 'not-installed' };
    const version = text.trim().split(/\s+/)[0] ?? '', state = await this.#signIn(file);
    return state === 'ready' ? { state, version, models: [DEFAULT, ...await this.#models(file)] } : { state, version };
  }

  /** The models of the account, from Claude Code's own start-up question. It is closed before anything goes to a model. Empty when it does not say. */
  async #models(file) {
    await fs.mkdir(this.#folder, { recursive: true });
    const how = this.#bridge.invocation(file, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--strict-mcp-config', '--setting-sources', '', '--tools', '']);
    return new Promise(resolve => {
      let child, rest = '', isOver = false;
      const finish = found => {
        if (isOver) return;
        isOver = true;
        clearTimeout(timer);
        if (child && child.exitCode === null) this.#bridge.kill(child);
        resolve((Array.isArray(found) ? found : []).filter(model => typeof model?.value === 'string' && model.value !== DEFAULT.id && MODEL.test(model.value)).slice(0, 60)
          .map(({ value, displayName }) => ({ id: value, name: typeof displayName === 'string' && displayName.trim() ? displayName.trim().slice(0, 60) : value })));
      };
      const timer = setTimeout(finish, 20_000);
      try { child = this.#spawn(how.command, how.args, { cwd: this.#folder, env: this.#environment(), windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'], ...how.options }); }
      catch { finish(); return; }
      child.on('error', () => finish());
      child.on('close', () => finish());
      child.stdin.on('error', () => {});   // it ended early; `close` says so
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', chunk => {
        const lines = (rest + chunk).split('\n');
        rest = lines.pop();
        for (const line of lines) {
          let message;
          try { message = JSON.parse(line); } catch { continue; }
          if (message?.type === 'control_response') finish(message.response?.response?.models);
        }
      });
      child.stdin.write(`${JSON.stringify({ type: 'control_request', request_id: 'models', request: { subtype: 'initialize' } })}\n`);
    });
  }

  /**
   * One answer, with `say` getting { type: 'text' | 'thinking', text }. Resolves when it is complete. Throws a problem when Claude does
   * not answer, and one with the code `cancelled` when `signal` stopped it.
   */
  async answer({ model, messages, thinking, signal, say }) {
    if (typeof model !== 'string' || !MODEL.test(model)) throw fail('That is not a model of Claude Code.');
    if (messages.at(-1)?.pictures?.length) throw fail(NO_PICTURES);
    const prompt = promptFrom(messages);
    if (prompt.length > LONGEST) throw fail('This chat is too long for Claude Code. Start a new one.');
    const file = this.#bridge.find();
    if (!file) throw because('unreached', fail(NOT_READY['not-installed']));
    if (this.#now() - this.#checked > CHECK_EVERY) {
      const state = await this.#signIn(file);
      if (state !== 'ready') throw fail(NOT_READY[state]);
    }
    await fs.mkdir(this.#folder, { recursive: true });   // an empty folder, so no project's settings are picked up
    await this.#ask(this.#bridge.invocation(file, argumentsFor({ model, thinking })), prompt, signal, say);
  }

  #ask(how, prompt, signal, say) {
    return new Promise((resolve, reject) => {
      let child, rest = '', errors = '', hasWords = false, result = null, isOver = false, isWhole = false;
      // Text that came whole and not bit by bit. Claude Code also reports a reached limit that way, so it is no answer until the result
      // says so, or the model that steps in would not be asked.
      const held = [];
      const finish = problem => {
        if (isOver) return;
        isOver = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', stop);
        if (problem) reject(problem); else resolve();
      };
      const stop = () => { if (child) this.#bridge.kill(child); finish(fail('Stopped', 'cancelled')); };
      const noAnswer = reason => { this.#checked = -Infinity; return fail(`Claude Code did not answer. ${reason.trim().slice(-LONGEST_REASON) || SAID_NOTHING}`); };
      const timer = setTimeout(() => { if (child) this.#bridge.kill(child); finish(noAnswer(`It took longer than ${MINUTES} minutes.`)); }, MINUTES * 60_000);
      if (signal?.aborted) return stop();
      signal?.addEventListener('abort', stop, { once: true });

      const pass = ({ type, text }) => { hasWords ||= type === 'text'; say({ type, text }); };
      const parser = createParser(event => {
        if (isOver) return;
        if (event.type === 'done') result = event;
        if ((event.type !== 'text' && event.type !== 'thinking') || !event.text) return;
        if (isWhole) held.push(event); else pass(event);
      });
      const read = line => {
        try { isWhole = JSON.parse(line)?.type === 'assistant'; } catch { isWhole = false; }
        parser.line(line);
      };
      try { child = this.#spawn(how.command, how.args, { cwd: this.#folder, env: this.#environment(), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], ...how.options }); }
      catch (error) { return finish(noAnswer(String(error.message))); }
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', chunk => {
        const lines = (rest + chunk).split('\n');
        rest = lines.pop();
        for (const line of lines) if (line.trim()) read(line);
      });
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', chunk => { errors = (errors + chunk).slice(-4000); });
      child.on('error', error => finish(noAnswer(String(error.message))));
      child.on('close', () => {
        if (isOver) return;
        if (rest.trim()) read(rest);
        if (result?.ok) held.forEach(pass);
        const said = held.map(event => event.type === 'text' ? event.text : '').join('');
        if (result?.ok && hasWords) return finish(null);
        const problem = noAnswer(result?.message || errors || said);
        // it ran to its end and said nothing, which is another thing than not running at all
        finish(result?.ok ? because('empty', problem) : problem);
      });
      child.stdin.on('error', () => {});   // it ended before it read the question; `close` says so
      child.stdin.end(prompt);
    });
  }
}

module.exports = { ClaudePlain, cleanEnvironment, promptFrom, argumentsFor, signInOf, NO_PICTURES };
