'use strict';
/*
 * Author: Claude Opus 5.6; a server that took too long is marked as slow, by Claude Mythos 5.2
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: The one way a request goes to a model server on the operator's own computers. The address is checked again, a name
 *          that leads outside the own network is refused, a redirect is never followed, and the server's key is taken out of
 *          whatever it says. Ported from LocalServer in LocalModels.swift and HTTP in ChatTypes.swift.
 * SRP/DRY check: Pass - what is asked is server-models.cjs and server-answer.cjs. Node's own http is used and not fetch, which gives
 *          up after five minutes while a big model may still be loading.
 */
const dns = require('node:dns');
const http = require('node:http');
const https = require('node:https');
const { fail } = require('./problem.cjs');
const { isPrivate, isPrivateNumber } = require('./server-list.cjs');

const LONGEST_REPLY = 20 * 1024 * 1024;
const SHOWN = 400;

/** `isOff`: nobody answered, as against a server that answered with a refusal (`status`). */
const off = sentence => Object.assign(fail(sentence), { isOff: true });
/** `isSlow`: it took too long. For a server that had answered before, that is not the same as nobody being there (model-cause.cjs). */
const slow = () => Object.assign(off(WORDS.ETIMEDOUT), { isSlow: true });
const OUTSIDE = 'That name leads outside your own network, so nothing was sent.';
const WORDS = { ECONNREFUSED: 'Could not connect to the server.', EHOSTUNREACH: 'Could not connect to the server.', ENETUNREACH: 'Could not connect to the server.', ENOTFOUND: 'A server with that name could not be found.', EAI_AGAIN: 'A server with that name could not be found.', ETIMEDOUT: 'The server took too long to answer.' };
const lost = error => error?.problem ? error : error?.code === 'ETIMEDOUT' ? slow() : off(WORDS[error?.code] ?? 'The connection to the server was lost.');

/** Also the own IPv6 addresses a name on this network can lead to: this computer, the own network and Tailscale. */
const isOwn = ({ address, family }) => family === 6 ? /^(::1$|f[cd]|fe[89ab])/i.test(address) : isPrivateNumber(address) || address.startsWith('169.254.');

/** Looks a name up and lets only own addresses through, so a name such as "box" cannot lead to the internet. */
function lookUp(host, options, done) {
  dns.lookup(host, { ...options, all: true }, (error, found) => {
    if (error) return done(error);
    const own = found.filter(isOwn);
    if (!own.length) return done(off(OUTSIDE));
    if (options.all) done(null, own); else done(null, own[0].address, own[0].family);
  });
}

/** Keys are never shown. Some servers repeat them in a refusal. */
const withoutKey = (server, text) => server.key ? text.replaceAll(server.key, '(your key)') : text;

/**
 * Resolves with Node's own response as soon as the server begins to answer. `route` "/…" stands beside the saved address,
 * anything else behind it. `seconds`: how long the server may say nothing.
 */
function open(server, route, { body, seconds, signal }) {
  return new Promise((resolve, reject) => {
    const url = route.startsWith('/') ? new URL(route, server.url) : new URL(`${server.url}/${route}`);
    if (!isPrivate(url.href) || url.origin !== new URL(server.url).origin) return reject(fail('That address does not work.'));
    const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const request = (url.protocol === 'https:' ? https : http).request(url, {
      method: data ? 'POST' : 'GET', lookup: lookUp, signal, timeout: seconds * 1000, agent: false,
      headers: { 'Content-Type': 'application/json', ...(data ? { 'Content-Length': data.length } : {}), ...(server.key ? { Authorization: `Bearer ${server.key}` } : {}) },
    }, resolve);
    request.on('timeout', () => request.destroy(slow()));
    request.on('error', error => reject(lost(error)));
    request.end(data);
  });
}

async function readAll(response, most) {
  const parts = [];
  let size = 0;
  try { for await (const part of response) { parts.push(part); size += part.length; if (size > most) break; } }
  catch (error) { throw lost(error); }
  return Buffer.concat(parts).toString('utf8');
}

/** The sentence for a refusal, with the server's own words where it gives any. */
async function refusal(server, response) {
  // more than is shown, so a key in it is whole and can be taken out
  const said = withoutKey(server, await readAll(response, SHOWN * 10)).slice(0, SHOWN).trim();
  return Object.assign(fail(`The server answered with error ${response.statusCode}. ${said}`.trim()), { status: response.statusCode });
}

const worked = response => response.statusCode >= 200 && response.statusCode < 300;

/** One whole answer as JSON. Undefined when it was no JSON. */
async function ask(server, route, options) {
  const response = await open(server, route, options);
  if (!worked(response)) throw await refusal(server, response);
  const text = await readAll(response, LONGEST_REPLY);
  try { return JSON.parse(text); } catch { return undefined; }
}

/** A stream line by line, split only at real line feeds: rarer line characters are legal inside JSON text. */
async function* lines(response) {
  let rest = Buffer.alloc(0);
  try {
    for await (const part of response) {
      rest = rest.length ? Buffer.concat([rest, part]) : part;
      for (let end; (end = rest.indexOf(10)) >= 0; rest = rest.subarray(end + 1)) yield rest.subarray(0, end).toString('utf8').replace(/\r$/, '');
    }
  } catch (error) { throw lost(error); }
  if (rest.length) yield rest.toString('utf8').replace(/\r$/, '');
}

module.exports = { open, ask, lines, refusal, worked, withoutKey };
