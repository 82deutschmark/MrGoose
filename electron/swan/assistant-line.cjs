'use strict';
/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The private line between the helper an assistant starts (mcp/swan-server.cjs) and the open app: a Windows named
 *          pipe that only the app makes. One call for each connection, as on the Mac: the call goes in as one line of JSON,
 *          the answer comes out as one line of JSON, and both ends hang up. Nothing listens on the network.
 *          Who may use it: the pipe has a new random name at each opening, and that name and a key are written to
 *          {data}/swan/assistant/line.json, a folder locked to the signed-in user. The helper reads both there and the app
 *          refuses a call without the key. Windows itself lets only the maker of such a pipe, the system and administrators
 *          write to it. Ported from AssistantSocket.swift, whose socket file with mode 0600 Windows does not have.
 *          Both ends are here, and nothing of Electron is loaded, because the helper runs without a window.
 * SRP/DRY check: Pass - carries calls and answers, and reads neither. Taking a call to the window is assistant.cjs; the
 *          conversation with an assistant is mcp/swan-server.cjs. Writing the file whole is whole-file.cjs.
 */
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { randomBytes, timingSafeEqual } = require('node:crypto');
const { fail } = require('./problem.cjs');
const { writeWhole } = require('./whole-file.cjs');

/** How long the helper waits for the app's answer: five minutes, as on the Mac. */
const PATIENCE = 300_000;
/** How long the app waits for a call on a connection that was opened. Another copy of the app that only looks sends none. */
const CALL_PATIENCE = 10_000;
/** How long another copy of the app is looked for before this one takes the line. */
const LOOK_PATIENCE = 1_000;
/** A call carries whole texts and whole web pages, but not more than this. */
const MOST_CHARACTERS = 16 * 1024 * 1024;
const LINE_FOLDER = 'assistant';
const LINE_FILE = 'line.json';
const PIPE_NAME = /^\\\\\.\\pipe\\mrgoose-swan-[0-9a-f]{32}$/;
const KEY = /^[0-9a-f]{64}$/;

// The Mac's sentences. The first names MrGoose's layout and its Set Up in place of the Mac app and its Settings.
const CLOSED = 'Swan Singer is not answering. Ask the user to open MrGoose with the Swan Singer layout and switch on "Let an assistant work here" in Set Up, then try again.';
const STOPPED = 'Swan Singer stopped before it answered. Check what is in the form before you try again.';
const TAKEN = 'Another copy of Swan Singer is already connected to your assistants.';
const NOT_OPENED = 'The connection for assistants could not be opened.';

const fileIn = folder => path.join(folder, LINE_FOLDER, LINE_FILE);

/** Where the app listens now, and the key it wants. Null when no app wrote it, or when it is not what the app writes. */
function lineIn(folder) {
  try {
    const found = JSON.parse(fs.readFileSync(fileIn(folder), 'utf8'));
    return typeof found?.pipe === 'string' && PIPE_NAME.test(found.pipe) && typeof found.key === 'string' && KEY.test(found.key) ? { pipe: found.pipe, key: found.key } : null;
  } catch { return null; }
}

/**
 * One line there and one line back. `said` is null when the other end is only to be found.
 * Gives `closed` when nobody is there, `answered` with the line, and `broken` when it broke off or took too long.
 */
function exchange(pipe, said, patience) {
  return new Promise(resolve => {
    let heard = '', isThere = false, isOver = false;
    const socket = net.connect(pipe);
    const end = outcome => {
      if (isOver) return;
      isOver = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(outcome);
    };
    const timer = setTimeout(() => end({ state: isThere || said === null ? 'broken' : 'closed' }), patience);
    socket.setEncoding('utf8');
    socket.once('connect', () => {
      isThere = true;
      if (said === null) end({ state: 'answered', text: '' }); else socket.write(`${said}\n`);
    });
    socket.on('data', part => {
      heard += part;
      const at = heard.indexOf('\n');
      if (at >= 0) end({ state: 'answered', text: heard.slice(0, at) });
      else if (heard.length > MOST_CHARACTERS) end({ state: 'broken' });
    });
    socket.once('error', () => end({ state: isThere ? 'broken' : 'closed' }));
    socket.once('close', () => end({ state: isThere ? 'broken' : 'closed' }));
  });
}

// ── The helper's end ──

/**
 * Asks the open app. `call` is { tool, arguments, by }; the answer is { text, failed }. Waits as long as the app works on it,
 * up to five minutes. Never rejects: when the app is not there, the answer says so.
 */
async function ask(call, folder, patience = PATIENCE) {
  const line = lineIn(folder);
  if (!line) return { text: CLOSED, failed: true };
  const heard = await exchange(line.pipe, JSON.stringify({ key: line.key, tool: call.tool, arguments: call.arguments ?? {}, by: call.by ?? null }), patience);
  if (heard.state === 'closed') return { text: CLOSED, failed: true };
  try {
    const answer = heard.state === 'answered' ? JSON.parse(heard.text) : null;
    if (typeof answer?.text === 'string' && typeof answer.failed === 'boolean') return { text: answer.text, failed: answer.failed };
  } catch { /* half an answer is none */ }
  return { text: STOPPED, failed: true };
}

// ── The app's end ──

/** A call as it came, or null when it is none, or comes without the key. */
function callIn(text, key) {
  let said;
  try { said = JSON.parse(text); } catch { return null; }
  if (!said || typeof said !== 'object' || typeof said.key !== 'string' || typeof said.tool !== 'string' || !said.tool || said.tool.length > 80) return null;
  const given = Buffer.from(said.key), wanted = Buffer.from(key);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;
  const isObject = said.arguments && typeof said.arguments === 'object' && !Array.isArray(said.arguments);
  const by = typeof said.by === 'string' ? said.by.split(/\s+/).filter(Boolean).join(' ').slice(0, 40) : '';
  return { tool: said.tool, arguments: isObject ? said.arguments : {}, by: by || null };
}

/** One connection: one call, one answer. */
function take(socket, key, answer) {
  let heard = '', isTaken = false;
  socket.setEncoding('utf8');
  // An empty call is only another copy of the app looking whether somebody is here.
  const silence = setTimeout(() => socket.destroy(), CALL_PATIENCE);
  socket.on('error', () => { /* the other end hung up; there is nobody to tell */ });
  socket.on('close', () => clearTimeout(silence));
  socket.on('data', part => {
    if (isTaken) return;
    heard += part;
    const at = heard.indexOf('\n');
    if (at < 0) { if (heard.length > MOST_CHARACTERS) socket.destroy(); return; }
    isTaken = true;
    clearTimeout(silence);
    const call = callIn(heard.slice(0, at), key);
    heard = '';
    if (!call) { socket.destroy(); return; }
    Promise.resolve().then(() => answer(call))
      .catch(error => { console.error('[mrgoose] a call of an assistant failed:', error); return { text: STOPPED, failed: true }; })
      .then(reply => { if (!socket.destroyed) socket.end(`${JSON.stringify({ text: String(reply?.text ?? ''), failed: reply?.failed === true })}\n`); });
  });
}

/**
 * Opens the line. `protect(directory)` locks a folder to the signed-in user; `answer(call)` gives { text, failed } and may take
 * its time. Gives `stop()`. Throws a sentence for the owner when the line cannot be opened.
 */
async function listen({ folder, protect, answer }) {
  if (process.platform !== 'win32') throw fail(NOT_OPENED);
  // A second copy of the app must not take the line away from the first.
  const other = lineIn(folder);
  if (other && (await exchange(other.pipe, null, LOOK_PATIENCE)).state !== 'closed') throw fail(TAKEN);
  const file = fileIn(folder);
  const pipe = `\\\\.\\pipe\\mrgoose-swan-${randomBytes(16).toString('hex')}`, key = randomBytes(32).toString('hex');
  const server = net.createServer(socket => take(socket, key, answer));
  // From the start, because an error that nobody listens for would end the whole app.
  server.on('error', error => console.error('[mrgoose] the line for assistants:', error));
  try {
    protect(path.dirname(file));
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(pipe, resolve);
    });
    // Only now, so that the file never names a pipe that is not there yet.
    await writeWhole(file, `${JSON.stringify({ pipe, key })}\n`);
  } catch (error) {
    console.error('[mrgoose] the line for assistants could not be opened:', error);
    if (server.listening) server.close();
    throw fail(NOT_OPENED);
  }
  let isStopped = false;
  return {
    /** Takes no more calls. A call that is being answered still gets its answer. */
    stop() {
      if (isStopped) return;
      isStopped = true;
      // The file goes first, and only when it is still this one: another copy of the app may have put its own there since.
      try { if (lineIn(folder)?.pipe === pipe) fs.rmSync(file, { force: true }); } catch (error) { console.error('[mrgoose] the line file for assistants could not be taken away:', error); }
      server.close();
    },
  };
}

module.exports = { ask, listen, PATIENCE, CLOSED, STOPPED };
