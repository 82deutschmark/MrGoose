// Author: Claude Opus 5.6
// Date: 26-Dec-2026
// PURPOSE: The DASH text transforms for connected agents (text_transforms, text_transform). Runs the same engine file the
//          Tools screens use, in its own context without access to files, network or the app. Local only.
// SRP/DRY check: Pass - one engine file for the screens and the agents; it is part of the client build.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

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
      const result = JSON.parse(engine.run(JSON.stringify(steps), text));
      return result.error ? { ok: false, problem: `Step ${result.error.stepIndex + 1}: ${result.error.message}` } : { ok: true, text: result.output, length: result.output.length };
    },
  };
}
module.exports = { createTextTools };
