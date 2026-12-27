/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Runs the DASH text engine (dash-engine.js, beside this file) in a classic worker, so that long texts never hold up the
 *          window. Takes { id, name, args } and answers { id, value } or { id, error }, where value is the engine's own text.
 *          Adds one call of its own, runMany, for many chains in one message. Used by swan/engine/worker-link.ts.
 * SRP/DRY check: Pass - passes calls on and nothing else. When the engine does not load, the worker's own error event says so.
 */
'use strict';

importScripts('dash-engine.js');

const dash = self.DashEngine;
if (!dash) throw new Error('The text engine did not start.');

/** The only names that may be called from outside. */
const PASSED_ON = new Set([
  'catalog', 'run', 'search', 'available', 'link', 'appendTag',
  'tapeCatalog', 'tapeBuild', 'tapeNewIds', 'translateCatalog', 'translateSplit', 'translateParse',
]);

/** A list of { steps, text } as JSON in, the list of what `run` gives as JSON out, in the same order. */
function runMany(jobsJson) {
  const results = JSON.parse(jobsJson).map((job) => dash.run(JSON.stringify(job.steps), job.text));
  return `[${results.join(',')}]`;
}

function answer(name, args) {
  if (name === 'runMany') return runMany(...args);
  if (!PASSED_ON.has(name)) throw new Error(`The text engine has no call named ${name}.`);
  return dash[name](...args);
}

self.onmessage = (event) => {
  const { id, name, args } = event.data;
  try {
    self.postMessage({ id, value: answer(name, args) });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
