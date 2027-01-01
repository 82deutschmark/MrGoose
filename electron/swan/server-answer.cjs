'use strict';
/*
 * Author: Claude Opus 5.6; an empty reply says that it was one, by Claude Mythos 5.2
 * Date: 31-Dec-2026 (first version 27-Dec-2026)
 * PURPOSE: One answer from one model on a server of the operator's own, in the chat format LM Studio, Ollama, llama.cpp and vLLM
 *          share, word by word. A setting the server refuses is left out and the question asked again. A server that answers
 *          and says nothing is marked as empty, so that it can be told from one that was not there. Ported from the asking
 *          half of LocalModels.swift.
 * SRP/DRY check: Pass - who is asked, and who steps in, is models.cjs; requests go through server-calls.cjs; the mark is
 *          model-cause.cjs.
 */
const { because } = require('./model-cause.cjs');
const { fail } = require('./problem.cjs');
const { open, lines, refusal, worked, withoutKey } = require('./server-calls.cjs');
const { fitted } = require('./server-models.cjs');

/** Large models on a cold server can think for minutes before the first word. */
const PATIENCE = 600;
const EFFORTS = { off: 'none', low: 'low', medium: 'medium', high: 'high' };

/** What stands in for a picture that cannot go along. */
const standIn = picture => `[A picture was here: ${picture.name}]`;

/** Plain text stays plain text, because some servers take nothing else. Only pictures need the list of parts. */
async function turnFor({ role, text, pictures = [] }, pictureAddress) {
  const words = text ? [text] : [], addresses = [];
  for (const picture of pictures) {
    const address = await pictureAddress(picture.file);
    if (address) addresses.push(address); else words.push(standIn(picture));
  }
  const content = words.join('\n\n');
  if (!addresses.length) return { role, content };
  return { role, content: [...(content ? [{ type: 'text', text: content }] : []), ...addresses.map(url => ({ type: 'image_url', image_url: { url } }))] };
}

/** With everything that was asked for first, then without thinking, then without sampling, then without both. More servers refuse thinking. */
function triesFor(effort, sampling) {
  const tries = [{ effort, sampling }];
  if (effort) tries.push({ sampling });
  if (sampling) { if (effort) tries.push({ effort }); tries.push({}); }
  return tries;
}

/** One line of the stream. Null for blank lines, keep-alives and token counts. */
function pieceOf(line, server) {
  if (!line.startsWith('data:')) return null;
  const payload = line.slice(5).trim();
  if (payload === '[DONE]') return { isLast: true };
  let chunk;
  try { chunk = JSON.parse(payload); } catch { return null; }
  const problem = typeof chunk?.error === 'string' ? chunk.error : chunk?.error?.message;
  if (typeof problem === 'string') throw fail(withoutKey(server, problem) || 'The server stopped with an error.');
  const choice = chunk?.choices?.[0], delta = choice?.delta ?? {};
  return {
    text: typeof delta.content === 'string' ? delta.content : '',
    // servers disagree on the name of the thinking field
    thinking: [delta.reasoning_content, delta.reasoning].find(value => typeof value === 'string') ?? '',
    speed: chunk?.timings?.predicted_per_second ?? chunk?.stats?.tokens_per_second,
    isLast: typeof choice?.finish_reason === 'string',
  };
}

/**
 * `server` with its key, `model` as Loader.ready gave it. `say` gets { type: 'text' | 'thinking' | 'speed' } parts. Resolves with
 * { sampled } once the reply is complete, and throws a problem when it is not.
 */
async function answerFrom(server, { model, levels, messages, thinking, sampling, pictureAddress, signal, say }) {
  const turns = [];
  for (const message of messages) turns.push(await turnFor(message, pictureAddress));
  const tries = triesFor(EFFORTS[fitted(thinking, levels)], sampling);
  let response, used;
  for (used of tries) {
    response = await open(server, 'chat/completions', {
      seconds: PATIENCE, signal,
      body: { model, messages: turns, stream: true, ...(used.effort ? { reasoning_effort: used.effort } : {}), ...(used.sampling ? { temperature: used.sampling.temperature, top_p: used.sampling.topP } : {}) },
    });
    if (![400, 422].includes(response.statusCode) || used === tries.at(-1)) break;
    response.resume();
  }
  if (!worked(response)) throw await refusal(server, response);

  let answered = false, complete = false, speed = 0;
  for await (const line of lines(response)) {
    const piece = pieceOf(line, server);
    if (!piece) continue;
    if (piece.thinking) say({ type: 'thinking', text: piece.thinking });
    if (piece.text) say({ type: 'text', text: piece.text });
    answered ||= !!(piece.text || piece.thinking);
    complete ||= piece.isLast;
    if (Number.isFinite(piece.speed) && piece.speed > 0) speed = piece.speed;
  }
  if (!answered) throw because('empty', fail('The server sent an empty reply.'));
  // a server that crashes in the middle just closes the line, which is no error by itself
  if (!complete) throw fail('The connection closed before the reply was finished.');
  if (speed) say({ type: 'speed', tokensPerSecond: speed });
  return { sampled: !!used.sampling };
}

module.exports = { answerFrom, pieceOf, standIn, triesFor };
