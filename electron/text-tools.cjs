// Author: Claude Opus 5.6
// Date: 26-Dec-2026
// PURPOSE: The DASH text transforms for connected agents (text_transforms, text_transform). Runs the same engine file the
//          Tools screens use, in its own context without access to files, network or the app. Local only.
// SRP/DRY check: Pass - one engine file for the screens and the agents; it is part of the client build.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// A transform can make a text many times longer (binary: about 9x). The engine runs in the app's main process, so a chain
// stops here before it can freeze the app.
const MAX_LENGTH = 1_000_000;

function createTextTools(clientDirectory) {
  let engine, catalog;
  const load = () => {
    if (engine) return;
    const context = vm.createContext({ TextEncoder, TextDecoder, btoa, atob });
    vm.runInContext(fs.readFileSync(path.join(clientDirectory, 'engine', 'dash-engine.js'), 'utf8'), context, { filename: 'dash-engine.js' });
    engine = context.DashEngine;
    catalog = JSON.parse(engine.catalog());
  };
  return {
    list({ query, group }) {
      load();
      const hits = query ? new Set(JSON.parse(engine.search(query))) : null;
      return {
        groups: catalog.groups,
        transforms: catalog.transforms.filter(t => (!hits || hits.has(t.id)) && (!group || t.group === group))
          .map(t => ({ id: t.id, name: t.label, group: t.group, ...(t.param ? { param: t.param.label, default: t.param.default } : {}) })),
      };
    },
    run({ steps, text }) {
      load();
      const unknown = steps.map(s => s.id).filter(id => !catalog.transforms.some(t => t.id === id));
      if (unknown.length) return { ok: false, problem: `Unknown transform: ${unknown.join(', ')}. Look it up with text_transforms.` };
      let current = text;
      for (const [index, step] of steps.entries()) {
        const result = JSON.parse(engine.run(JSON.stringify([step]), current));
        // Each step runs alone, so the engine always calls it step 1.
        if (result.error) return { ok: false, problem: result.error.message.replace(/^step \d+/, `Step ${index + 1}`) };
        current = result.output;
        if (current.length > MAX_LENGTH) return { ok: false, problem: `Step ${index + 1} (${step.id}) made the text longer than ${MAX_LENGTH.toLocaleString('en')} characters. Use fewer steps or a shorter text.` };
      }
      return { ok: true, text: current, length: current.length };
    },
  };
}
module.exports = { createTextTools };
