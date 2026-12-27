'use strict';
/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The two helper programs of the Models screen, when they are installed: LM Studio's "lms", which starts its server on
 *          this computer, and Tailscale's own, which lists the operator's computers. Ported from LMStudio.swift, Tailscale.swift
 *          and Command.swift.
 * SRP/DRY check: Pass - starts these two and nothing else; Claude Code is claude-plain.cjs. Asking a server is server-models.cjs.
 */
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { fail } = require('./problem.cjs');

const DEFAULT_PORT = 1234;
const NO_SERVERS = new Set(['ios', 'android', 'tvos']);

const isFile = file => fs.stat(file).then(found => found.isFile(), () => false);
const suffix = () => (process.platform === 'win32' ? '.exe' : '');
async function firstOf(files) { for (const file of files) if (await isFile(file)) return file; return null; }
const inPath = name => String(process.env.PATH ?? '').split(path.delimiter).filter(folder => path.isAbsolute(folder)).map(folder => path.join(folder, name));

/** Without a shell, so nothing in an argument can be run as a command. */
async function run(program, args, { seconds, start = spawn }) {
  // a file and no pipe: "lms" leaves a program running that would hold a pipe open for good
  const file = path.join(os.tmpdir(), `mrgoose-${randomUUID()}.txt`), output = await fs.open(file, 'wx', 0o600);
  try {
    const code = await new Promise((resolve, reject) => {
      const child = start(program, args, { windowsHide: true, stdio: ['ignore', output.fd, output.fd], env: { ...process.env, TAILSCALE_BE_CLI: '1' } });
      const timer = setTimeout(() => { child.kill(); reject(fail(`${path.basename(program)} took too long to answer.`)); }, seconds * 1000);
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('exit', status => { clearTimeout(timer); resolve(status); });
    });
    return { worked: code === 0, text: await fs.readFile(file, 'utf8') };
  } finally {
    await output.close();
    await fs.rm(file, { force: true }).catch(() => {});   // still held by the program that goes on; the system clears it later
  }
}

/** Tailscale's own list as the operator's computers. Phones, TVs, tagged and shared ones are left out. */
function computersIn(text) {
  let status;
  // the program may print a warning line before the data
  try { status = JSON.parse(text.slice(text.indexOf('{'))); } catch { throw fail('Tailscale did not answer. Is it switched on?'); }
  if (status?.BackendState !== 'Running') throw fail('Tailscale is not connected.');
  return Object.values(status.Peer ?? {}).flatMap(peer => {
    const address = (Array.isArray(peer?.TailscaleIPs) ? peer.TailscaleIPs : []).find(one => typeof one === 'string' && !one.includes(':'));
    const system = String(peer?.OS ?? ''), network = String(peer?.DNSName ?? '');
    if (!address || peer.UserID !== status.Self?.UserID || peer.Tags?.length || NO_SERVERS.has(system.toLowerCase()) || network.includes('.mullvad.ts.net')) return [];
    // the first part of the network name is what Tailscale itself shows; the host name can be "localhost"
    return [{ name: network.split('.')[0] || String(peer.HostName ?? address), address, system, online: peer.Online === true }];
  }).sort((one, other) => Number(other.online) - Number(one.online) || one.name.localeCompare(other.name));
}

class OwnComputers {
  #home; #start; #programs;
  constructor({ home = os.homedir(), start = spawn, programs } = {}) {
    this.#home = home; this.#start = start;
    this.#programs = programs ?? {
      lms: () => firstOf([path.join(home, '.lmstudio', 'bin', `lms${suffix()}`), ...inPath(`lms${suffix()}`)]),
      tailscale: () => firstOf([...(process.env.ProgramFiles ? [path.join(process.env.ProgramFiles, 'Tailscale', 'tailscale.exe')] : []),
        '/Applications/Tailscale.app/Contents/MacOS/Tailscale', '/opt/homebrew/bin/tailscale', '/usr/local/bin/tailscale', ...inPath(`tailscale${suffix()}`)]),
    };
  }

  /** LM Studio's address here, at the port set in LM Studio. */
  async here() {
    let port;
    try { ({ port } = JSON.parse(await fs.readFile(path.join(this.#home, '.lmstudio', '.internal', 'http-server-config.json'), 'utf8'))); } catch { /* not there: the usual one */ }
    return `http://127.0.0.1:${Number.isInteger(port) && port > 0 && port < 65536 ? port : DEFAULT_PORT}/v1`;
  }

  async canStart() { return await this.#programs.lms() !== null; }

  async startStudio() {
    const program = await this.#programs.lms();
    if (!program) throw fail('LM Studio was not found. Install it, or add another server below.');
    const { worked, text } = await run(program, ['server', 'start'], { seconds: 40, start: this.#start });
    if (!worked) throw fail(`LM Studio did not start its server. ${text.trim().slice(-300)}`.trim());
  }

  async list() {
    const program = await this.#programs.tailscale();
    if (!program) throw fail('Tailscale is not installed on this computer.');
    const { worked, text } = await run(program, ['status', '--json'], { seconds: 10, start: this.#start });
    if (!worked) throw fail('Tailscale did not answer. Is it switched on?');
    return computersIn(text);
  }
}

module.exports = { OwnComputers, computersIn };
