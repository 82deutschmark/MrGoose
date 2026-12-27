'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Single calls to the OpenCode service that runs on this computer (its v2 API), and starting that service. OpenCode writes its
 *          address and password to a private state file at each start. They are read fresh for every call, never kept, never shown, and
 *          only sent to this computer. Ported from OpenCodeClient.swift; the shapes are those of packages/protocol/openapi.json, 2.6.6.
 * SRP/DRY check: Pass - which models are offered and a question from start to end are opencode-plain.cjs. server-calls.cjs is not used,
 *          because it speaks to model servers, which take a key and not a name with a password.
 */
const childProcess = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { fail } = require('./problem.cjs');

const HERE = new Set(['127.0.0.1', 'localhost', '[::1]']);
const NOT_RUNNING = 'OpenCode is not running. Open it, then try again.';
const CALL_SECONDS = 30, START_SECONDS = 30, LONGEST_REASON = 600;

const usualFile = () => path.join(process.env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state'), 'opencode', 'service.json');
const off = () => Object.assign(fail(NOT_RUNNING), { isOff: true });

/** Where OpenCode's command line is usually found: with its desktop app, by its own installer, and on the PATH. */
function usualPrograms(environment = process.env, platform = process.platform) {
  const isWindows = platform === 'win32', home = os.homedir();
  const names = isWindows ? ['opencode.exe', 'opencode-cli.exe', 'opencode.cmd'] : ['opencode'];
  const folders = [
    ...(isWindows && environment.LOCALAPPDATA ? [path.join(environment.LOCALAPPDATA, 'Programs', 'ai.opencode.desktop')] : []),
    path.join(home, '.opencode', 'bin'), ...(isWindows ? [] : ['/opt/homebrew/bin', '/usr/local/bin']),
    ...(environment.PATH ?? environment.Path ?? '').split(path.delimiter).filter(folder => path.isAbsolute(folder)),
  ];
  return folders.flatMap(folder => names.map(name => path.join(folder, name)));
}

class OpenCodeService {
  #file; #programs; #invocation; #spawn;

  /** `invocation(file, args)`: the Claude bridge's, which knows how Windows starts a .cmd. The rest is only given by the tests. */
  constructor({ invocation, file = usualFile, programs = usualPrograms, spawn = childProcess.spawn }) {
    this.#invocation = invocation; this.#file = file; this.#programs = programs; this.#spawn = spawn;
  }

  /** Address, password and version, or the problem that OpenCode is off. Only an address on this computer counts. */
  async #reach() {
    let found;
    try { found = JSON.parse(await fs.readFile(this.#file(), 'utf8')); } catch { throw off(); }
    let address;
    try { address = new URL(found?.url); } catch { throw off(); }
    if (address.protocol !== 'http:' || !HERE.has(address.hostname) || typeof found.password !== 'string') throw off();
    return { address, password: found.password, version: typeof found.version === 'string' ? found.version : '' };
  }

  async version() { return (await this.#reach()).version; }

  /** One call. Gives the answer's JSON, or null when it has none. `route` begins with /api/ and has its own parts encoded already. */
  async call(method, route, { body, signal } = {}) {
    const { address, password } = await this.#reach();
    const patience = AbortSignal.timeout(CALL_SECONDS * 1000);
    let response, text;
    try {
      response = await fetch(new URL(route, address), {
        method, redirect: 'error', signal: signal ? AbortSignal.any([signal, patience]) : patience,
        headers: { Authorization: `Basic ${Buffer.from(`opencode:${password}`).toString('base64')}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      text = await response.text();
    } catch (error) {
      if (signal?.aborted) throw fail('Stopped', 'cancelled');
      if (patience.aborted) throw fail('OpenCode took too long to answer.', 'slow');
      // the state file outlives the service, so an address nobody listens at is the usual sign that it is off
      if (error?.cause?.code === 'ECONNREFUSED') throw off();
      throw fail('The connection to OpenCode was lost.');
    }
    let answer = null;
    try { answer = text ? JSON.parse(text) : null; } catch { /* said below, or not needed */ }
    if (response.ok) return answer;
    if (response.status === 401) throw fail('OpenCode did not take its own password. Start OpenCode again.');
    const reason = [answer?.message, answer?.error?.message, answer?.data?.message].find(value => typeof value === 'string' && value.trim());
    throw Object.assign(fail(reason ? `OpenCode said: ${reason.trim().slice(0, LONGEST_REASON)}` : `OpenCode answered with an error (${response.status}).`), { status: response.status });
  }

  async #program() {
    for (const file of this.#programs()) if (await fs.stat(file).then(found => found.isFile(), () => false)) return file;
    return null;
  }
  async canStart() { return !!await this.#program(); }

  /** Starts OpenCode's own background service, which stays on after this app closes, as when OpenCode itself starts it. */
  async start() {
    const file = await this.#program();
    if (!file) throw fail('OpenCode was not found on this computer.');
    const how = this.#invocation(file, ['service', 'start']);
    const environment = Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== 'ELECTRON_RUN_AS_NODE'));
    await new Promise((resolve, reject) => {
      let child;
      const timer = setTimeout(() => reject(fail('OpenCode did not start in time.')), START_SECONDS * 1000);
      const finish = problem => { clearTimeout(timer); if (problem) reject(problem); else resolve(); };
      // No pipes: the service would keep them open, and this would wait for ever.
      try { child = this.#spawn(how.command, how.args, { cwd: os.homedir(), env: environment, windowsHide: true, stdio: 'ignore', ...how.options }); }
      catch { finish(fail('OpenCode could not be started.')); return; }
      child.on('error', () => finish(fail('OpenCode could not be started.')));
      child.on('exit', code => finish(code === 0 ? null : fail('OpenCode did not start. Open it yourself once to see why.')));
    });
  }
}

module.exports = { OpenCodeService, usualPrograms, NOT_RUNNING };
