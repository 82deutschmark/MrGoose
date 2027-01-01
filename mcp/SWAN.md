# Swan Singer's tools for assistants, in MrGoose

Author: Claude Mythos 5.2
Date: 31-Dec-2026
Status: the line, the catalogue and four groups of tools are written. Nothing here was tried in the running app. What was run is in section 9.

## 1. What this is

1. `mcp/swan-server.cjs` is the helper an assistant such as Claude Code, Codex, Gemini or OpenCode starts. It speaks the Model Context Protocol over stdin and stdout and offers the Mac app's 43 tools by the Mac app's names, inputs and descriptions.
2. `mcp/swan-catalog.cjs` is the list of those tools and the opening instructions, copied from `Sources/SwanCore/AssistantTools*.swift` of Swan Singer at f2ee593. Only the first sentence of the instructions differs: it names the Swan Singer layout of MrGoose in place of the Mac app.
3. It is a second server beside MrGoose's own (`mcp/server.cjs`, `mcp/catalog.cjs`). Those two files, their tools and their launch guard are not changed and not used here.
4. The tools work only while MrGoose is open with the Swan Singer layout and the owner's switch "Let an assistant work here" is on. At any other time every call answers: `Swan Singer is not answering. Ask the user to open MrGoose with the Swan Singer layout and switch on "Let an assistant work here" in Set Up, then try again.`

## 2. Before an assistant is connected

1. Serious first: the seal is not in yet. On the Mac every answer and every error leaves through one place where sealed challenges are kept in. That place exists here (`AssistantDeskStore.answer` and the token `ASSISTANT_FENCE`), and nothing provides the seal yet. Until it does, `status`, `tabs` and `form` answer for a sealed challenge as for any other. Do not add this server to an assistant's settings before the seal is provided.
2. The switch has no place on a screen yet. It is kept as `mg.swan.assistant.on.v1` and is off until a screen calls `SwanAssistants.setOn(true)`.
3. The desk starts only when something wakes it. `shell/swan-root.component.ts` has to name `SWAN_ASSISTANTS` in its list `EARLY`.
4. An installed copy packs only the files its builder's list names. `electron-builder.config.cjs` has to name `mcp/swan-catalog.cjs` and `mcp/swan-server.cjs`.

## 3. How an assistant starts it

1. From a checkout: `node mcp/swan-server.cjs`, with the checkout as the folder the data is in (`data/swan`).
2. From an installed copy: MrGoose's own program with `ELECTRON_RUN_AS_NODE=1` and the path of `mcp/swan-server.cjs`, and `MRGOOSE_SWAN_DIR` set to the app's `swan` folder.
3. Where the helper looks for the app, in this order: `MRGOOSE_SWAN_DIR`; the folder `swan` beside `MRGOOSE_MCP_DIRECTORY`; the folder `swan` in `MRGOOSE_DATA_DIR`; `data/swan` beside the `mcp` folder.
4. The helper lists its tools by itself, so a session can start before the app is open. It looks for the app anew at each call, so the app can be closed and opened again in the middle of a session.
5. When `mcp/swan-catalog.cjs` changes, as after an update, a running helper reads it anew between two calls and sends `notifications/tools/list_changed`. A change to `mcp/swan-server.cjs` itself needs a new session.

## 4. From a shell

1. `node mcp/swan-server.cjs --help` says this in words.
2. `node mcp/swan-server.cjs --tool` lists every tool with its inputs.
3. `node mcp/swan-server.cjs --tool tabs` uses one that needs no input.
4. `node mcp/swan-server.cjs --tool send '{"tab":"2"}'` uses one with inputs, as one JSON object. That form works in Git Bash.
5. `node mcp/swan-server.cjs --tool send -` reads the JSON object from standard input. Use it from PowerShell and cmd, which do not pass quotation marks on as they are.
6. The answer is printed and the exit code is 0. When it did not work, the reason goes to the error output and the exit code is 1.

## 5. How a call travels

1. The helper reads `{data}/swan/assistant/line.json`: the name of a pipe and a key. No such file means the app is not listening.
2. It connects to the pipe and writes one line of JSON: `{ key, tool, arguments, by }`. `by` is the assistant's name from its greeting: Claude Code, Codex, Gemini, OpenCode, or the title it gave itself. From a shell it is "A shell".
3. `electron/swan/assistant.cjs` checks the key and that the tool is in the catalogue, gives the call an id and sends it to the window as `swan:assistant:call`.
4. In the window, `client/src/app/swan/assistant/desk.store.ts` notes the call in its list, runs the tool, and answers with `swan:assistant:answer`.
5. Main writes one line of JSON back, `{ text, failed }`, and both ends hang up. One call for each connection, as on the Mac.
6. The helper waits up to 300 seconds, as on the Mac. After that it says: `Swan Singer stopped before it answered. Check what is in the form before you try again.`
7. When the switch or the layout goes off, the window closes or loads again, or the app quits, the line closes and a call that still waits ends with `Swan Singer is closing.`

## 6. Who can use the line

1. Nothing listens on the network. The line is a Windows named pipe, made by `electron/swan/assistant-line.cjs` and by nothing else.
2. The pipe gets a new random name each time it is opened. The name and a random key are written to `{data}/swan/assistant/line.json`, and that folder is locked to the signed-in user with the same `protectDirectory` that locks MrGoose's own `mcp` folder.
3. The app answers a call only when it carries the key. A connection without it is dropped without an answer.
4. Windows' own default for a pipe made this way lets its maker, the system and administrators write to it, and nobody else. That is read from Windows' documentation and was not tried here; the key is what the app itself checks.
5. A second copy of the app does not take the line from the first. It finds the first one answering and says: `Another copy of Swan Singer is already connected to your assistants.` The desk then tries again every five seconds, as on the Mac.
6. The line is for Windows. On another system it is not opened, and the switch says: `The connection for assistants could not be opened.`

## 7. What is built, and what answers that it is not

1. Built in the app: `status`, `form`, `transforms`, `transform`, `tabs`, `show_tab`.
2. Every other tool is listed, so that a skill written for the Mac finds every name, and answers in one sentence: `The tool {name} is not built in the Windows app yet.`
3. What the built tools leave out against the Mac, because the port does not have it yet:
   3a. No tool opens the page of a tab that was never shown since the app started. `status` and `form` say so and name `show_tab`.
   3b. `tabs` does not say what is kept of a form, whether a series is being sent, who opened a tab, or which tabs closed by themselves.
   3c. `form` does not give text that was in the form before, or the literal names a marker should replace.
   3d. A tab is found by its number, or by the name `tabs` shows for it: the name it was given, or the code of the try it holds.

## 8. For whoever adds tools

1. A group of tools is one file in `client/src/app/swan/assistant/` that exports a `ToolGroup`: `{ tools: { name: handler } }`. It gets one row in `TOOL_GROUPS` of `registry.ts`. Nothing else changes.
2. A handler is `(call: ToolInputs, world: ToolWorld) => Promise<string>`. It answers in plain text, in the Mac's words where the Mac has them.
3. What goes wrong is thrown as `new ToolTrouble(sentence)`. Anything else that is thrown reaches the assistant only as "That did not work. Try it again.", and the console has the rest.
4. Inputs are read with `ToolInputs` (`text`, `flag`, `number`, `list`, `exact`, `texts`, `share`, `items`, `steps`), which takes what models really write: "" for left out, "true" for a yes, "3" for 3, one text for a list, JSON text for a list or an object.
5. Stores are fetched with `world.get(TOKEN)` at the moment they are needed.
6. Work on a tab's page goes through `world.inLine(tab, work)`, which waits for the owner's own work there and for Chrome.
7. `finders.ts` has which tab a call means (`tabOf`, `named`), its number and its line; `page-words.ts` has the Mac's sentences about a page.
8. No error message lists more than three names. That is the Mac's rule since a list of names in one error ended an assistant's session.
9. The seal: implement `AssistantFence` (`enter`, `leave`) and provide it under `ASSISTANT_FENCE` in `shell/swan.providers.ts`. A tool reads what `enter` noted for its call from `world.watch`.

## 9. What was run on 31-Dec-2026

1. The helper with `--help`, with `--tool` alone, with a name that is no tool, and with `--tool tabs` while no app was open.
2. The helper over stdin with a greeting, `tools/list` and one `tools/call` while no app was open. It answered all three.
3. The pipe by itself, with a throwaway script and a scratch folder: a call and its answer, a call with a wrong key, a second copy that finds the first, and closing. The folder's lock was left out of that run.
4. A comparison of every description in the catalogue with the Mac's source files, by a throwaway script.
5. The client's type check, looking only at `swan/assistant/` and the shared files with my lines: no errors there.
6. Not run: the app, a call from the helper through the app's window, any tool's handler, the lock on the folder.
