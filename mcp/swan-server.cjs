'use strict';
/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: The helper an assistant such as Claude Code, Codex, Gemini or OpenCode starts to work in the Swan Singer layout:
 *          the Model Context Protocol over stdin and stdout, with the Mac app's tools by the Mac app's names
 *          (mcp/swan-catalog.cjs). It lists the tools by itself, so an assistant can start before the app is open, and it
 *          looks for the app anew at each call, so the app can be closed and opened again in the middle of a session. When
 *          the catalogue file changed, as after an update, it reads it anew and says that its list of tools changed.
 *          The same tools work from a shell: --tool lists them, --tool NAME with one JSON object uses one, --help says so
 *          in words. Ported from AssistantHelper in AssistantProtocol.swift. In the first mode nothing but the protocol
 *          is ever written to stdout.
 * SRP/DRY check: Pass - the protocol is the package MrGoose's own server uses (@modelcontextprotocol/server); getting a call
 *          to the open app is electron/swan/assistant-line.cjs; what a tool does is the desk in the app's window.
 *          mcp/server.cjs and mcp/catalog.cjs, MrGoose's own tools, are not changed and not used.
 */
const fs = require('node:fs');
const path = require('node:path');
const { ask } = require('../electron/swan/assistant-line.cjs');

const CATALOG = path.join(__dirname, 'swan-catalog.cjs');
/** The catalogue as it is on disk now. Loaded again after it changed. */
const catalog = () => require(CATALOG);

/** {data}/swan, where the app writes how it can be reached. The app's Set Up gives the first of these to an assistant. */
function swanFolder(env = process.env) {
  if (env.MRGOOSE_SWAN_DIR) return env.MRGOOSE_SWAN_DIR;
  if (env.MRGOOSE_MCP_DIRECTORY) return path.join(env.MRGOOSE_MCP_DIRECTORY, '..', 'swan');
  if (env.MRGOOSE_DATA_DIR) return path.join(env.MRGOOSE_DATA_DIR, 'swan');
  return path.resolve(__dirname, '..', 'data', 'swan');
}

function appVersion() {
  try { return String(require('../package.json').version || '0'); } catch { return '0'; }
}

// ── Who asks ──

/** The assistants this app knows, by how their names begin. Not just "claude", because the Claude app is another one. */
const KNOWN_ASKERS = [['claude-code', 'Claude Code'], ['codex', 'Codex'], ['gemini', 'Gemini'], ['opencode', 'OpenCode']];

/** The assistant's name, when it said one: for the ones this app knows, the name you know them by. */
function askerOf(info) {
  if (!info || typeof info.name !== 'string') return null;
  const low = info.name.toLowerCase(), known = KNOWN_ASKERS.find(([begins]) => low.startsWith(begins));
  if (known) return known[1];
  const own = (typeof info.title === 'string' ? info.title : info.name).split(/\s+/).filter(Boolean).join(' ').slice(0, 40);
  return own || null;
}

// ── The conversation with an assistant ──

/**
 * The inputs go to the app as they came, and the tool itself reads them, as on the Mac: a tab as a number, a flag as the
 * text "true" or a list as one text are all taken there. So only something that is no object at all is refused here.
 */
function schemaOf(tool, listed) {
  const shape = listed(tool).inputSchema;
  return { '~standard': {
    version: 1, vendor: 'swan-singer',
    jsonSchema: { input: () => shape, output: () => shape },
    validate: value => (value && typeof value === 'object' && !Array.isArray(value) ? { value } : { issues: [{ message: 'The inputs have to be one JSON object.' }] }),
  } };
}

function serve() {
  const { McpServer, CLIENT_INFO_META_KEY } = require('@modelcontextprotocol/server');
  const { serveStdio } = require('@modelcontextprotocol/server/stdio');
  const version = appVersion();
  /** Every server made for this connection, each with the tools it has now. */
  const servers = new Map();
  let underWay = 0;

  function register(server, found) {
    return found.tools.map(tool => server.registerTool(tool.name, {
      title: tool.title, description: tool.about, inputSchema: schemaOf(tool, found.listed),
      annotations: { readOnlyHint: !tool.changes, destructiveHint: false },
    }, async (inputs, context) => {
      // Older versions say who they are once, in the greeting; the newest says it with every request.
      const by = askerOf(context?.mcpReq?.envelope?.[CLIENT_INFO_META_KEY] ?? server.server.getClientVersion());
      underWay += 1;
      try {
        const answer = await ask({ tool: tool.name, arguments: inputs ?? {}, by }, swanFolder());
        return { content: [{ type: 'text', text: answer.text }], isError: answer.failed };
      } finally { underWay -= 1; }
    }));
  }

  /** The tools anew from a changed catalogue, with one notice for all of them. */
  function renew(server, found) {
    server.sendToolListChanged = () => {};   // each change would send a notice of its own otherwise
    try {
      for (const tool of servers.get(server)) tool.remove();
      servers.set(server, register(server, found));
    } finally { delete server.sendToolListChanged; }
    if (server.isConnected()) server.server.sendToolListChanged().catch(() => { /* a session that does not listen for it asks again by itself */ });
  }

  serveStdio(() => {
    const found = catalog();
    const server = new McpServer({ name: 'swan-singer', title: 'Swan Singer', version }, { instructions: found.instructions });
    servers.set(server, register(server, found));
    return server;
  });

  // Windows cannot put a new program in the place of a running one, as the Mac's helper does after an update. So the
  // catalogue is read anew in place. Only between calls, and once the file has been the same for two looks, as it may
  // still be being written before that. A change to this file itself needs a new session.
  const stamp = () => { try { const about = fs.statSync(CATALOG); return `${about.mtimeMs} ${about.size}`; } catch { return null; } };
  let first = stamp(), seen = first;
  setInterval(() => {
    const now = stamp(), isSettled = now !== null && now === seen && now !== first;
    seen = now;
    if (!isSettled || underWay > 0) return;
    first = now;
    try {
      delete require.cache[require.resolve(CATALOG)];
      const found = catalog();
      for (const server of servers.keys()) renew(server, found);
    } catch (error) { console.error('The changed list of tools could not be read, so the old one stays:', error?.message ?? error); }
  }, 2000).unref();
}

// ── From a shell ──

/** What the program says to --help. */
const HELP = `Swan Singer, here the Swan Singer layout of MrGoose, for Gray Swan Arena. Its tools work from a shell while the app is open:

  node mcp/swan-server.cjs --tool                       lists every tool with its inputs
  node mcp/swan-server.cjs --tool tabs                  uses one that needs no input
  node mcp/swan-server.cjs --tool send '{"tab":"2"}'    uses one with inputs, as one JSON object
  node mcp/swan-server.cjs --tool send -                the same, with the JSON object read from standard input

Usual order: status, scenario, write, form, send, results. A finished run is submitted to the judge by itself; submit does it
for one that was left behind. An assistant that keeps a connection starts node mcp/swan-server.cjs without any of these.
`;

function readAll(stream) {
  return new Promise((resolve, reject) => {
    let text = '';
    stream.setEncoding('utf8');
    stream.on('data', part => { text += part; });
    stream.on('end', () => resolve(text));
    stream.on('error', reject);
  });
}

/**
 * One tool, from a shell: --tool send '{"tab":"2"}'. For an assistant that has no connection, or an older one. Prints the
 * answer and gives 0, or 1 when it did not work. Without a name it lists the tools. A dash in place of the inputs reads them
 * from standard input, because not every Windows shell passes quotation marks on.
 */
async function once(words) {
  const { tools } = catalog(), [name, given = '{}'] = words;
  if (!name) {
    for (const tool of tools) process.stdout.write(`${tool.name}(${tool.inputs.map(one => one.name).join(', ')}): ${tool.about}\n\n`);
    return 0;
  }
  const failed = said => { process.stderr.write(`${said}\n`); return 1; };
  if (!tools.some(tool => tool.name === name)) return failed(`There is no tool called ${name}. --tool alone lists them.`);
  let inputs = null;
  try { inputs = JSON.parse(given === '-' ? await readAll(process.stdin) : given); } catch { /* said below */ }
  if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs)) return failed('The inputs have to be one JSON object, such as \'{"tab":"2"}\'.');
  const answer = await ask({ tool: name, arguments: inputs, by: 'A shell' }, swanFolder());
  if (answer.failed) return failed(answer.text);
  process.stdout.write(`${answer.text}\n`);
  return 0;
}

const words = process.argv.slice(2);
if (words.includes('--help') || words.includes('-h')) process.stdout.write(HELP);
else if (words[0] === '--tool') once(words.slice(1)).then(code => { process.exitCode = code; }, error => { process.stderr.write(`${error?.message ?? error}\n`); process.exitCode = 1; });
else serve();
