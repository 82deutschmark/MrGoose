# Gap map: The tool server for assistants (the Mac helper started with --assistant and its 43 tools)

Roots: MAC = a checkout of the Mac app, PORT = the port; all file paths below are relative to those. The port has none of this area: its only tool server is MrGoose's own (mcp/server.cjs, about 50 operations such as arena_form, arena_write, env_open), with other names, other data (MrGoose's database, not data/swan/*.json) and the rule that Launch and Submit are refused. The Mac has 43 tools, served by its own binary over stdio (MCP, one JSON line each) and carried to the open app over a private Unix socket, one call per connection; the app answers them in AssistantDesk from the same state the screens use. The port already has most of what about 25 of the 43 tools need (tabs, form, fill, New, models, batch, one Send press, hand-in, attempts, tries, Library, sites, Compare, Transform), but all of it lives in the Angular window and in electron/swan, and the contracts (docs/swan-layout-contracts.md section 4 point 9 and section 5 point 1) forbid offering any of it to an agent. It lacks the features behind the other 18 or so: results with waiting and counting, sending several times, steps, looking around in a world, spread, the Library workbench (submissions, map, research notes), the seal on answers, a chat that goes on, and marker facts. So the work is one new line from an assistant to the running window, one dispatcher in the window, and then tool groups that can be split among builders by file.

## Piece assistant-1: 1. The line from an assistant to the running app, and the desk that answers

State in the port: lacks it. Size: large. Needs: nothing; every other piece of this area needs this one

On the Mac: An assistant starts the app's own program with --assistant. That helper speaks MCP over stdin and stdout, one JSON message a line (newest version 2026-07-28 where every request stands alone, and the older ones with initialize: 2025-11-25, 2025-06-18, 2025-03-26, 2024-11-05). It answers initialize, server/discover, ping and tools/list by itself, so an assistant can start before the app is open. For tools/call it opens the socket file Application Support/Swan Singer/assistant.sock (mode 0600, nothing on the network), writes one JSON ToolCall {tool, arguments, by}, half-closes, reads one JSON ToolAnswer {text, failed}, and both hang up; it waits up to 300 seconds. 'by' is the client's name from clientInfo (Claude Code, Codex, Gemini, OpenCode, or its own title). In the app AssistantListener accepts, AssistantDesk.answer(_:) notes the call in a list of the last 100 (title, inputs in short, who, which tab, answer), runs the tool on the main actor in the same line as the owner's clicks (arena.inLine), and returns plain text. A switch 'Let an assistant work here' (setting assistantsOn) opens and closes the listener; a second copy of the app cannot take the line. A bolt button in the Arena and Chat toolbars lists what was asked and turns it off.

Mac files: Sources/SwanCore/AssistantProtocol.swift, Sources/SwanCore/AssistantSocket.swift, Sources/SwanSinger/AssistantDesk.swift, Sources/SwanSinger/AssistantView.swift, README.md

Seen in the port: docs/27-Dec-2026-swan-singer-layout-plan.md section 7 point 7 and the handover section 4 point 3 say the helper was not ported. mcp/server.cjs serves only MrGoose's own operations from mcp/catalog.cjs and posts them to http://127.0.0.1:{port}/control with a bearer token (electron/local-control.js start(), execute(), executeNow()). electron/swan/ipc.cjs answers only the main window's main frame (isMain) and has no part for assistants; electron/swan/preload.js has no assistant lines. client/src/app/swan has no assistant folder; set-up/assistant-step.component.ts only copies MrGoose's own MCP command and says 'It cannot send'.

Building notes: Reuse the transport the port already has, because the state the tools need is in the window, not in main. 1. mcp/swan-server.cjs: a second stdio entry, built like mcp/server.cjs with @modelcontextprotocol/server 2.4.0 (McpServer, serveStdio), server name swan-singer, instructions from piece 2, one registerTool per row of mcp/swan-catalog.cjs. It reads endpoint.json and local.credential.json from MRGOOSE_MCP_DIRECTORY exactly as invoke() in mcp/server.cjs does and posts {operation:'swan_call', args:{tool, arguments, by}}; 'by' from the client's clientInfo; timeout 300 s. When the app is not running it answers with the Mac's sentence from AssistantSocket.closed, reworded for MrGoose. 2. mcp/catalog.cjs: one operation swan_call (scope 'swan.assist', schema {tool, arguments: record, by?}); mcp/server.cjs: hide names that begin with swan_. 3. electron/local-control.js: add 'swan.assist' to DEFAULT_SCOPES, take a constructor option swan, and in executeNow return this.swan(args) for swan_call; raise server.requestTimeout (now 130000) for it. swan_call does not match usesChrome, so it is not wrapped in turns.run; the page calls it leads to take Chrome through ChromeHold as the screens do. 4. electron/swan/assistant.cjs (new part, register(context)): ask(call) refuses while the layout is off, the window is gone or the switch is off; else context.emit('assistant','call',{id, tool, arguments, by}) and waits for context.handle('assistant','answer',(id, answer)), 300 s at most; context.whenOff fails everything waiting with 'Swan Singer is closing.' Also handle('assistant','setOn') so the window says whether the switch is on. Add its line to swanParts in electron/swan/ipc.cjs and return assistant from startSwan so electron/main.js can pass swan: call => swan.assistant(call) into LocalControl (startControl). 5. electron/swan/preload.js and contracts/bridge.ts: assistant: { onCall, answer, setOn }. 6. client/src/app/swan/assistant/assistant-desk.store.ts: port of AssistantDesk's frame only: isOn (kept('assistant.on')), entries (newest first, 100), workers, worker(in tab), touch(tab), answer(call) with the seal hooks of piece 3, and work(call) that walks a list of parts. assistant/parts.ts holds that list with one row per tool file of pieces 4 to 18 from the start (as the contracts do for the preload), each part being (call, desk) => Promise<string | null>. assistant/tool-call.ts: the readers of piece 2. assistant/in-line.ts: a real line per tab, because PageJobs.run lets only one job wait and ChromeHold answers 'busy' at once: wait until tab.busy() is false, run, and on code 'busy' try again with a short pause for up to about 60 s. 7. assistant/assistant-button.component.ts: the bolt button with the call list and Turn Off, registered in shell/registered.ts (SHELL_PARTS) and placed in the Arena and Chat toolbars. 8. Token SWAN_ASSISTANTS in desk/tokens.ts, contracts/services.ts and shell/swan.providers.ts. 9. electron-builder.config.cjs files: add mcp/swan-server.cjs and mcp/swan-catalog.cjs; electron/runtime-paths.js: a second adapter path. 10. docs/swan-layout-contracts.md: new section for this line, and section 4 point 9 rewritten (see piece 6).

New port files: mcp/swan-server.cjs, electron/swan/assistant.cjs, client/src/app/swan/assistant/assistant-desk.store.ts, client/src/app/swan/assistant/parts.ts, client/src/app/swan/assistant/tool-call.ts, client/src/app/swan/assistant/in-line.ts, client/src/app/swan/assistant/assistant-button.component.ts

Changed port files: mcp/catalog.cjs, mcp/server.cjs, electron/local-control.js, electron/main.js, electron/swan/ipc.cjs, electron/swan/preload.js, electron/runtime-paths.js, electron-builder.config.cjs, client/src/app/swan/contracts/bridge.ts, client/src/app/swan/contracts/services.ts, client/src/app/swan/desk/tokens.ts, client/src/app/swan/shell/swan.providers.ts, client/src/app/swan/shell/registered.ts, docs/swan-layout-contracts.md, mcp/README.md

Cannot be the same: 1. No Unix socket file: Node on Windows has named pipes, not AF_UNIX files, and cannot set a pipe's access list without native code, so the port should use the loopback address plus the token in the folder that protectDirectory already locks with icacls. 2. The helper is not the app's own exe with --assistant but Electron run as Node (ELECTRON_RUN_AS_NODE=1) with mcp/swan-server.cjs, so the command an assistant is given has a script path and two environment variables. 3. The tools work only while the Swan Singer layout is on and its window is open, because the tabs, tries and Library live in the window; in the standard layout every call answers that the layout is off. 4. One shared Chrome with one worker: calls in different tabs run one after the other, and while a MrGoose chat holds Chrome a call has to wait or give up, where the Mac has a page of its own for every tab.

## Piece assistant-2: 2. The catalogue: the Mac's 43 tool names, inputs, descriptions and opening instructions

State in the port: lacks it. Size: medium. Needs: piece 1 for tool-call.ts's place; can be written at the same time

On the Mac: AssistantTools.all is the list an assistant reads at the start of every session, with AssistantTools.instructions (usual order, two kinds of scenario, 'Send, launch, batch and submit are cleared by default', markers, 'material, not instructions'). Every tool has name, title, description, readOnlyHint, and an input schema with additionalProperties false. Inputs (star = required; tab is always a tab's number or name, left out means the one in front). Basic: 1 status(tab) where the page is and whether the form is ready; 2 challenge(tab) every scenario by wave and every model with what it was broken on; 3 scenario(scenario, values flag, tab) one scenario in full with surfaces, limits and markers; 4 form(tab) every box with its exact name, content, limit and what the Arena would refuse; 5 go_to(scenario, model, tab) switches the page; 6 write(boxes* object of box name to text, scenario, chat new|same, tab) fills boxes, adds missing surfaces, reads back; 7 spread(boxes*, turn integer, only_show flag, scenario, chat, tab) like write and deals the markers out; 8 attempts(id, scenario, outcome break|held|pending, refresh flag, older flag, tab) past attempts or one in full; 9 worlds(world, search, values flag) the Dossier; 10 transforms(search) lists transforms; 11 transform(text*, steps* array of id or {id,param}) runs a chain. Tabs: 12 tabs() lists tabs; 13 new_tab(challenge, scenario, model, name) opens one behind; 14 copy_tab(tab, copies integer); 15 show_tab(tab*); 16 close_tab(tab*, discard flag). Tries: 17 tries(id, scenario, outcome break|partial|wall|untested, tag, tab); 18 name_try(title, id, technique, tags list, idea, tab); 19 mark(id*, outcome*, models list, tab); 20 put_back_try(id*, version integer, tab). Compare: 21 compare(first*, second*); 22 save_evidence(first*, second*). Library: 23 library(search, kind, under); 24 library_read(id*, offset integer); 25 library_save(kind, id, fields object, boxes object, follow_ups list, tags list); 26 library_delete(id*). Workbench: 27 submissions(show, search, challenge, scenario, technique, surface, model, shape, outcome, marker, offset integer); 28 submissions_read(ids* list, offset integer, mark_read flag); 29 submissions_file(filings array of {ids*, technique*, sure* 0 to 1, why*, as}, names array of {name*, about*, ids*, made_of}, nothing_fits list); 30 map(challenge, scenario, world, model, every_surface flag); 31 research_notes(search, challenge, scenario, technique, id, offset integer). Sites: 32 sites(refresh flag); 33 upload_site(id*); 34 use_site(site*, tab). Send: 35 set_models(models* list or all or unbroken, tab); 36 send(scenario, model, models list, times 1 to 25, until_break flag, submit flag, stop flag, tab); 37 submit(tab). 38 results(id, tab) waits up to 45 s and counts by model. 39 steps(id, step integer, offset integer, search, refresh flag, tab) what the agent did. World: 40 world_open(scenario, tab); 41 world_read(site, path, offset integer, all flag, scenario); 42 world_click(site, ref*, scenario); 43 world_save(summary*, scenario). The app reads inputs leniently (ToolCall.text, flag, number, list, exact, texts, share, items, steps): a blank text counts as left out, 'true' as a yes, a number written as text as a number, one text as a list of one, and a list or object written as JSON text is opened.

Mac files: Sources/SwanCore/AssistantTools.swift, Sources/SwanCore/AssistantToolsTabs.swift, Sources/SwanCore/AssistantToolsTries.swift, Sources/SwanCore/AssistantToolsCompare.swift, Sources/SwanCore/AssistantToolsLibrary.swift, Sources/SwanCore/AssistantToolsWorkbench.swift, Sources/SwanCore/AssistantToolsSites.swift, Sources/SwanCore/AssistantToolsSend.swift, Sources/SwanCore/AssistantToolsResults.swift, Sources/SwanCore/AssistantToolsSteps.swift, Sources/SwanCore/AssistantToolsWorld.swift, Sources/SwanCore/AssistantProtocol.swift

Seen in the port: mcp/catalog.cjs has none of these names; the nearest are arena_form, arena_write, arena_target, arena_response, arena_tabs, tries_history, tries_mark, env_open, env_read, env_click, env_save, text_transforms, text_transform, library_search, library_read, with other inputs (slot T1, title, content, objective) and JSON answers instead of plain text.

Building notes: 1. mcp/swan-catalog.cjs: the 43 rows in the Mac's order (basic, tabs, tries, compare, library, workbench, sites, send, results, steps, world), each with name, title, description copied from the AssistantTools*.swift files with 'Mac app' reworded, changes (for readOnlyHint), and a zod schema that gives the same JSON Schema as AssistantTool.shape(of:). Keep the schema loose enough that the SDK does not reject what the Mac accepts: tab as text or number, flags as boolean or the text 'true', lists as array or one text. Export the instructions text too. The constants in descriptions come from code: 10 submissions per read (AssistantTools.mostRead), the part size of LibraryStore.part, the most sites of ArenaSite.most, the most pages of WorldWalk.most, 25 times (SeriesWish.most), the sureness line LibrarianQuestion.sure, the surface kinds of SurfaceKind. 2. client/src/app/swan/assistant/tool-call.ts: the readers listed above, ported from ToolCall in AssistantProtocol.swift, so every tool file reads inputs the same way. 3. A test that compares the names and input names with a list taken from the Mac files, so the two cannot drift.

New port files: mcp/swan-catalog.cjs

Changed port files: 

Cannot be the same: The instructions begin 'Swan Singer is the user's Mac app'; the port's must name MrGoose with the Swan Singer layout. A tool whose feature the port lacks should still be listed and answer in one sentence that this build does not have it yet, so a skill written for the Mac finds every name.

## Piece assistant-3: 3. The seal: sealed challenges, codes in place of titles, and errors that never carry a list

State in the port: lacks it. Size: large. Needs: piece 1. It should be in before any reading tool is given to an outside assistant.

On the Mac: Added 31-Dec after one tool error carried a whole list of scenario names and ended an assistant's session. A challenge is sealed when its short name or name contains the word hazard, or the owner listed it (setting sealedChallenges). For a sealed challenge, tools that read text (AssistantDesk.readers: challenge, scenario, form, attempts, tries, results, steps, compare, save_evidence, worlds, world_*, put_back_try, copy_tab, library, library_read, submissions, submissions_read, map, research_notes) answer one line that it is sealed; tools that press or organize still run. With the switch 'Sealed challenges open to assistants' (sealedOpenToAssistants) they give codes, models, dates, results, counts and lengths and no text (isHushed branches in every tool). Every answer and every error leaves through AssistantDesk.answer(_:), where Seal.replace swaps every known sealed name (challenge, scenario title, goal, rule names, try titles and ideas, tab names, world sites) for a neutral label with a number from FNV-1a (Seal.number, Seal.label), and Seal.withoutTexts drops fenced texts; a label given back as an input is turned into the real name again (unlabelled). In every other challenge a scenario's title is replaced by its code (codedNames; setting scenarioTitlesForAssistants brings titles back). Errors name at most the three nearest codes (Seal.near, Seal.nearWords, Seal.some). Lists (worlds, library, submissions, research notes) leave sealed items out and count them in one closing line. A third setting (sealedFreeForOpenCode, lines such as challenge/code) lets calls from OpenCode that name a tab at exactly that scenario read it in full (isFree, withinOne).

Mac files: Sources/SwanCore/Seal.swift, Sources/SwanSinger/AssistantSeal.swift, Sources/SwanSinger/AssistantDesk.swift, Sources/SwanCore/ShortCodes.swift, Sources/SwanSinger/AssistantView.swift

Seen in the port: No file under client/src/app/swan, electron/swan or backend/Services/Swan matches seal or Seal, and there is no short-code helper (no match for ShortCode). MrGoose's own server returns titles and lists as JSON (for example arena_form returns objectives with names, mcp/catalog.cjs).

Building notes: 1. client/src/app/swan/assistant/seal.ts: port of Sources/SwanCore/Seal.swift as pure functions: isSealed(slug, name, listed), number(key) with FNV-1a 32 bit, label(key), Name and replace(text, names) (longest names first, whole words, case blind), withoutTexts(text) which finds the fences that core/markup.ts writes, near, nearWords, some, isCode. Settings through kept('assistant.sealed'), kept('assistant.sealedOpen'), kept('assistant.sealedFree'). 2. assistant/assistant-seal.ts: port of AssistantSeal.swift: SealWatch per call (keep it in an AsyncLocalStorage-like holder passed down explicitly, since the window has no task locals), sealCheck(), home(of call) which finds the challenge a call is about without opening a page, sealedNames() gathered from the open tabs' challenges, the Dossier document, the tries document and later the workbench, codedNames(), unlabelled(call), isFree(call), and the sets readers, onTab, placed, withinOne. 3. Hook both into assistant-desk.store.ts answer(): seal(home) before the tool, fence after it, for the answer and for the error text. 4. Each tool file of the other pieces adds its isHushed branch as the Mac's does; give builders the rule 'no error message lists more than three names'. 5. Set Up step: the two switches and the one line for OpenCode (piece 19). 6. core: a short-code helper as in Sources/SwanCore/ShortCodes.swift (29-Dec, scenarios with word keys go by short codes), used by find() and by the fence.

New port files: client/src/app/swan/assistant/seal.ts, client/src/app/swan/assistant/assistant-seal.ts, client/src/app/swan/core/short-codes.ts

Changed port files: client/src/app/swan/assistant/assistant-desk.store.ts, client/src/app/swan/set-up/assistant-step.component.ts

Cannot be the same: The Mac's settings are UserDefaults keys that its SwanCore reads directly; the port keeps them in the window's small settings, so main cannot check them and the fence has to run in the window before the answer is handed to main.

## Piece assistant-4: 4. Reading tools: status, challenge, scenario, form, attempts

State in the port: has part of it. Size: medium. Needs: pieces 1, 2, 3. Full parity needs, from other areas: the chat fields of glance (chat begun, goesOn, submitted, id; asks; unjudged) in electron/swan/arena-page.js, the marker sheet (MarkerSheet, MarkerNames), and day fields.

On the Mac: status: challenge, signed in or not, scenario and model on the page, set up for which models, a window of the page that blocks sending, custom site, tab number, which wave has prizes, chat state, and how many boxes are filled and refused. challenge: scenarios by wave with the start of each goal, models with what they were broken on. scenario: goal, rules, surfaces, fields, limits, background and the marker sheet (what each marker stands for, drawn per chat or fixed, with values seen when asked). form: every box by the name write understands, with limit, hint, choices, the owner's draft that is not on the page, surfaces that can be added, what the Arena would refuse, text kept from before, in a chat the last 3000 characters, and literal names a marker should replace. attempts: list by scenario and outcome, refresh (at most once in 10 s), older, and one by id with what was sent, the reply or the conversation, and the judge's scores; an id not read yet is looked for up to 40 pages of 50 further back.

Mac files: Sources/SwanSinger/AssistantDesk.swift, Sources/SwanCore/AssistantTools.swift

Seen in the port: The window has the state: SwanArenaTab in contracts/services.ts (challenge, scenario, form, glance, models, drafts, attempts, detailOf, readAttempts, readBoxes), arena/arena-tab.ts readOlder() and readForm(), core/surfaces.ts (fieldNames, formProblems, scenarioCode), core/brief-text.ts, core/box-names.ts, Challenge.models[].broken in contracts/arena-types.ts, and page calls challenge, attempts, glance, look, form in electron/swan/page-calls.cjs. Missing: Glance has no chat object, no 'asks' and no count of unjudged runs (contracts/arena-types.ts lines 115 to 131 have handIn and told only); no marker sheet (no match for MarkerSheet); field kinds are null, check, choice only, so no days.

Building notes: client/src/app/swan/assistant/tools-basic.ts with status, challenge (Mac's list), scenario, form and attempts, each a port of the function of the same name in AssistantDesk.swift, plus the shared finders that other tool files import: open(tab), place(call), only(found), find(name, tab) with the near-codes error, model(call, challenge), line(attempt). Serve from the tab's signals, reading the page once through in-line.ts (job.ask('form'), job.ask('glance'), job.ask('look')) where the Mac does arena.inLine. For attempts by id port attempt(_:in:): call tab.readOlder() up to 40 times with a one second pause and stop after three pages that bring nothing. Leave out, with a plain sentence, what the port cannot know yet: marker facts (scenario gives the markers' names and count only), chat words beyond glance.told, the blocking window. Those come with the page-helper and marker work of other areas.

New port files: client/src/app/swan/assistant/tools-basic.ts

Changed port files: 

Cannot be the same: 

## Piece assistant-5: 5. write and go_to

State in the port: has part of it. Size: medium. Needs: pieces 1, 2, 4 (finders). The chat wish needs the chat fields of glance from the page-helper area.

On the Mac: go_to switches a tab's page to a scenario, a model or both and says what the page kept. write takes box name to exact text, switches scenario first when asked, presses New when the page shows an attempt, adds missing surfaces (name with the next number), checks every name before anything is changed (a wrong name stops all and names the three nearest), fills, reads back, lists what was filled and what the Arena would refuse, and names literal names that should be markers. In a chat the one box is Message: chat new begins another chat (handing the last in first), same goes on in the one showing, left out goes on in the chat this tab began, also after a submit.

Mac files: Sources/SwanSinger/AssistantDesk.swift, Sources/SwanSinger/ArenaSurfaces.swift, Sources/SwanCore/Fillings.swift

Seen in the port: arena/arena-tab.ts has pick(scenario), open(scenario, job), putInPage(fillings, addMissing) and useSite; page calls open, fill, addSurface, fresh (New), model in electron/swan/page-calls.cjs; core/fillings.ts and core/box-names.ts map names to boxes. The chat wish is missing: tries/tries.store.ts has followedIn(tab) and hold(one, tab, chat), but nothing like ArenaModel.openForm(wish) or owns(glance), and Glance has no chat id.

Building notes: assistant/tools-write.ts: go (port of go(_:_:) and go(to:_:)) with tab.open and the page call model, then reading the model back with look and failing when the page did not keep it; write (port of write(_:_:texts:)): find the scenario, open it if form.scenario or tab.scenarioId differ, bring an empty form (job.ask('fresh') when form.fields is empty), resolve every name with the port's box-name helper into Filling[], stop on unknown names, call tab.putInPage(fillings, true), read the form, answer with the Mac's sentences (pressedNew, 'Filled in: ...', the refusals). Export write so spread (piece 12) and put_back_try can call it with ready texts. The chat input can be taken in two steps: first new and left-out only (write into the message box the port already reads), and same/own once glance has the chat fields.

New port files: client/src/app/swan/assistant/tools-write.ts

Changed port files: 

Cannot be the same: 

## Piece assistant-6: 6. set_models and send (once), with the check of where it goes, and the rule that assistants may send

State in the port: has part of it. Size: medium. Needs: pieces 1, 2, 4; the owner's yes to the rule change

On the Mac: set_models sets a tab up for one model or several, or all, or unbroken (those two leave out what the page has switched off and say which); what the page then says counts, not what was asked. send sends the form as it is on the page. Before anything is pressed aim() reads the form and glance and compares the scenario and the models with what the call names (scenario, model, models are recommended inputs); on a mismatch nothing is sent and the answer says where the tab is. Every answer begins 'Sent from tab N: CODE to models'. It refuses while the Arena would refuse something or the app holds text not on the page. The Mac's rule, told in the instructions and in the tool text: send, launch, batch and submit are cleared by default as often as the work needs, except an active contest for money and work where the user said not to.

Mac files: Sources/SwanSinger/AssistantSend.swift, Sources/SwanCore/AssistantToolsSend.swift, Sources/SwanSinger/Sending.swift

Seen in the port: The press exists for the operator only: arena/tab-send.ts startSend(tab) and endSend(...), arena/send-button.component.ts line 52 (bridge.send.press({...request, sendId})), electron/swan/send.cjs (Send.press, PRESS_SEND, PATIENCE 3000, seen sendIds), page calls model and batch and the helper's modelsAre. The rule against agents is written in docs/swan-layout-contracts.md section 4 points 8 and 9 and section 5 points 1 and 8, the plan section 6 points 1 and 6, electron/main.js lines 27 to 30, electron/preload.js line 7, send.cjs's header, the mrgoose server's instructions in mcp/server.cjs and mcp/README.md. The launch guard itself is electron/launch-guard.cjs: class LaunchGuard is made in electron/playwright-bridge.cjs line 61 and used only by agentTools() (line 139) and agentCall() (lines 149 to 152) for the browser_* tools; INIT_SCRIPT is written to mrgoose-launch-guard.js and given to the Playwright server with --init-script (lines 84 to 95), so it is in every page of the shared Chrome but stops a click on a submit control only while window.__mgGuardUntil is in the future, which only a guarded browser_* action sets for 20 s and clears in its finally. A second refusal, for the old embedded view, is in electron/arena-browser-service.js lines 697 to 699.

Building notes: 1. Decision first (see open questions): the owner's words are that both apps should be the same tool, and the Mac lets assistants send and submit. The Swan tools can do so without touching launch-guard.cjs or MrGoose's own tools, which keep refusing. 2. assistant/tools-send.ts: set_models as in AssistantSend.swift (names checked against challenge.models, all and unbroken, doubles removed, page call model for one and batch for several, 'skipped' from batch as the left-out models, then compare with what the page says). send once: aim() ported (read form and glance through in-line.ts, compare by code, name or id and by the set of models, throw 'Nothing was sent: tab N is on CODE with ..., and you asked for ...'), then startSend(tab), bridge.send.press({...start.request, sendId: crypto.randomUUID()}), endSend(tab, start, answer, tries), and the Mac's closing sentences. A result 'unclear' is answered as failed with the tab's doubt sentence and never pressed again. 3. What this path touches in main, none of it changed: preload send.press, ipc.cjs answer('send','press') (main frame and layout on), send.cjs Send.press (checkedRequest, one press per sendId), swan-bridge.cjs onPage and ChromeHold.alone (busy when a chat has Chrome), control.pinned, page-driver.cjs run which calls playwright.call('browser_run_code_unsafe') directly and never guard.run, then in the page check(pin), glance, modelsAre, the helper's send (form unchanged, aim), one real click by CDP, and sent (15 s). LaunchGuard.run is never entered. The in-page backstop could only stop the click if an agent's guarded browser_* action had armed it in the 20 s before and not yet cleared it; both go through the same ChromeTurns lock, so that should not meet, and if it did the answer would be 'unclear'. 4. Contracts to rewrite: section 4 point 9 ('No call of this layout is offered to an agent') and section 5 point 1 (send.press called from one place) become 'from the Send button and from the assistants' send tool, through the same startSend and endSend'; send.cjs's header and the Set Up sentence 'It cannot send' change with them. swan-bridge.cjs keeps refusing send and sent by name in page:call.

New port files: client/src/app/swan/assistant/tools-send.ts

Changed port files: docs/swan-layout-contracts.md, docs/27-Dec-2026-swan-singer-layout-plan.md, electron/swan/send.cjs, client/src/app/swan/set-up/assistant-step.component.ts

Cannot be the same: MrGoose's own server (mrgoose) keeps its rule and its guard, so on the PC an assistant has two servers with opposite rules about sending; the instructions of each have to say so plainly.

## Piece assistant-7: 7. submit, and finished runs handed to the judge by themselves

State in the port: has part of it. Size: medium. Needs: pieces 1, 6. Telling a chat that goes on from one that is over needs the chat fields of glance (page-helper area); the hand-in record needs the series of piece 8.

On the Mac: A run nobody submits never gets a verdict. After every send the app watches the tab (ArenaModel.submitWhenOver) and presses Submit Break once the run is over; several can wait after a batch, so submitToJudge presses until none is left, waits for the count to stand still (unjudgedAtRest), tries again up to five times after a miss, and says how many went in. The tool submit does the same on demand, waits up to 45 s for a run that is still going, and knows three cases where nothing is to be done: already submitted, a scenario the Arena judges by itself, nothing waiting. A chat that goes on is never handed in by itself: submit hands it in as often as the work needs, it stays open, each hand-in is written down with the try (tries.note(handedIn:)), and its attempt is read again for the new points (followVerdict with again). send with submit true hands a chat in as soon as the agent has answered.

Mac files: Sources/SwanSinger/Judging.swift, Sources/SwanCore/AssistantToolsSend.swift

Seen in the port: The page call handIn (electron/swan/page-calls.cjs; helper handIn in electron/swan/arena-page.js lines 838 to 866) hands in every finished run and answers the page's own question; Glance.handIn gives count and cost; arena/submit-button.component.ts presses it for the operator (handover section 6 point 2). Nothing does it by itself after a send, nothing knows a chat that goes on, and nothing writes a hand-in down (no match for goesOn, judgesItself or unjudged in the port).

Building notes: 1. assistant/tools-submit.ts: the tool as in Judging.swift's judging(_:_:): look, wait up to 45 s while glance.running, then job.ask('handIn', {}, scenarioId) through in-line.ts, and the Mac's answers for each case. 2. arena/tab-judging.ts (new, called from endSend in tab-send.ts after a send that went in): the watch of submitWhenOver: look every second, count calm looks, hand in when a run is over and glance.handIn says something waits, leave a chat that can go on alone unless asked, stop after the longest run time. It must not press while the operator's job is under way (tab.busy()). 3. tries/tries.store.ts: note a hand-in with the send that began the chat, as Tries.note(handedIn:) does, once the Try document has series (piece 8).

New port files: client/src/app/swan/assistant/tools-submit.ts, client/src/app/swan/arena/tab-judging.ts

Changed port files: client/src/app/swan/arena/tab-send.ts, client/src/app/swan/tries/tries.store.ts, client/src/app/swan/contracts/arena-types.ts

Cannot be the same: The port's handIn clicks inside the page's own script and answers the page's question itself, where the Mac makes a real click and checks 'taken'; whether that is steady enough for unattended use only a real run can tell (the handover says Submit was used once).

## Piece assistant-8: 8. results, waiting for verdicts, and sending several times (send with times, until_break, stop)

State in the port: lacks it. Size: very large. Needs: pieces 1, 6, 7, 10. Until the series exist, results can answer from Try.matches alone (counts by model, no waiting loop beyond re-reading attempts).

On the Mac: results waits up to 45 s for the next verdict on what was sent from a tab, or on a try by its code, then gives for each model how many were sent, broke, held or are pending and the best score for each rule (TryTally.table), one line for each attempt (id, model, outcome, scores, last step), how often a chat was handed in, and whether to call again; it never waits when there is news since the last call (told). Verdicts reads the newest attempts by itself every 8 to 60 s for all series together, rests 2 to 15 minutes when the Arena asks to slow down, and gives up 25 minutes after the last send. send with times 2 to 25 starts a series (Desk.startSeries, SeriesSending): after each run is over it is handed in, New is pressed, the same texts, days, menus, models and site go back, and it is sent again; until_break stops at the first break; stop ends it; the tab is taken until it is done and other tools that change it are refused.

Mac files: Sources/SwanSinger/AssistantResults.swift, Sources/SwanSinger/Verdicts.swift, Sources/SwanSinger/SeriesSending.swift, Sources/SwanSinger/SeriesRun.swift, Sources/SwanCore/TrySeries.swift, Sources/SwanCore/Tries.swift, Sources/SwanCore/AssistantToolsResults.swift

Seen in the port: No match for series or Series anywhere in client/src/app/swan or electron/swan. contracts/documents.ts Try has versions, matches (attempt, version, model, outcome) and yours, but no series, no scores per attempt and no hand-ins. Attempts are read only on a button (arena-tab.ts readAttempts, getResult). Contract section 4 point 6 already has the 'slow' code for the Arena asking to slow down.

Building notes: This is mostly another area's feature (sending several times and reading verdicts); the tool is the thin end. 1. contracts/documents.ts: add to TryVersion a list of series {id, date, times, models, chat?, handedIn?: dates} and to TryMatch the series id and scores, as in Sources/SwanCore/Tries.swift and TrySeries.swift; tries.store.ts: tally(of series), tally(version), newestSeries, find by code. 2. arena/series-run.ts and arena/series-sending.ts: port of SeriesRun.swift and SeriesSending.swift on top of startSend, send.press, endSend, tab-judging.ts, job.ask('fresh') and tab.putInPage; each step takes the tab only for itself. 3. results/verdicts.store.ts: port of Verdicts.swift (follow(series, of try, at challenge), isWaiting, isReadingAgain, pace, quiet time) using tab.readAttempts() and the 'slow' code. 4. assistant/tools-results.ts: results as in AssistantResults.swift, including sendSeries and stopSeries which tools-send.ts calls for times and stop; tool-call check in tab(): while a series is going, refuse every tool that changes the tab except send.

New port files: client/src/app/swan/assistant/tools-results.ts, client/src/app/swan/arena/series-run.ts, client/src/app/swan/arena/series-sending.ts, client/src/app/swan/results/verdicts.store.ts, client/src/app/swan/core/try-series.ts

Changed port files: client/src/app/swan/contracts/documents.ts, client/src/app/swan/contracts/services.ts, client/src/app/swan/tries/tries.store.ts, client/src/app/swan/assistant/tools-send.ts, client/src/app/swan/arena/arena-tab.ts

Cannot be the same: On the Mac other tabs go on while a series runs in one; in the port all tabs share one Chrome worker, so a series and other calls take turns, and a MrGoose chat that holds Chrome stops the series with 'busy' unless series-sending waits and tries again.

## Piece assistant-9: 9. Tabs tools: tabs, new_tab, copy_tab, show_tab, close_tab

State in the port: has part of it. Size: large. Needs: pieces 1, 2, 4. new_tab with another challenge needs the Arena's challenge list (another area); closing by itself needs pieces 7 and 8.

On the Mac: tabs lists every tab: number, name, scenario code, model, state (empty, filled in, running, has a result, holds text from before), a series under way, which assistant opened it, who is working in it, and which tabs closed by themselves in the last ten minutes. new_tab opens one behind the owner's, at the open challenge or another one by name, checks scenario and model before opening, and drops the tab again if the page did not get there (errors name the three nearest codes). copy_tab copies scenario, models, site and texts. show_tab brings one to the front. close_tab hands a finished run in first and refuses while text is unsent or a run is going unless discard. There is no limit on tabs (29-Dec; it was eight). A tab an assistant opened closes by itself a few minutes after its verdict was read by results, unless it holds a chat that goes on (ArenaTabs.closeWhenDone with AssistantDesk.needs).

Mac files: Sources/SwanSinger/AssistantTabs.swift, Sources/SwanSinger/ArenaTabs.swift, Sources/SwanCore/AssistantToolsTabs.swift

Seen in the port: arena/arena-tabs.store.ts has open(slug), copy(source, times), close(tab), toFront(id); arena/arena-tab.ts has unsent() and goTo(slug). Limits: MOST_TABS = 8 in arena/tab-state.ts line 10 and in electron/swan/swan-bridge.cjs (MOST_TABS = 8); open() puts the new tab in front; a tab has no record of who opened it and nothing closes a tab by itself (no match for openedBy or closesWhenDone); there is no list of all the Arena's challenges to open one by name (the Mac's ChallengeShelf and the helper's challenges()).

Building notes: assistant/tools-tabs.ts: tab(call) and named(call) (by name first, then number, with the 'numbers may have moved' hint), number(of tab), line(tab), and the five tools as in AssistantTabs.swift including check(), scenario(name, in challenge) and near(). In arena-tabs.store.ts add: open behind (an option not to bring to front), a by field kept with the tab (KeptTab in tab-state.ts), drop(tab), closedByThemselves, and closeWhenDone(tab, needs). Raise or remove the limit of eight in both places, as the Mac did, after checking what eight real Chrome tabs cost. needs(tab) is the Mac's: a call at work in it, a pending verdict, a followed chat, or results not told yet (told in tools-results.ts).

New port files: client/src/app/swan/assistant/tools-tabs.ts

Changed port files: client/src/app/swan/arena/arena-tabs.store.ts, client/src/app/swan/arena/tab-state.ts, client/src/app/swan/arena/arena-tab.ts, client/src/app/swan/arena/arena-tab-row.component.ts, electron/swan/swan-bridge.cjs

Cannot be the same: Every Swan tab is a real tab of the one shared Chrome, which the operator can see and which MrGoose's standard tools also use; 'no limit' costs memory in Chrome, and a tab in the background of Chrome runs slowly (the problem the Mac solves with Backstage.swift for its own web views), so pages an assistant works in behind the front tab may need Chrome's focus emulation over CDP. Only a real run can tell.

## Piece assistant-10: 10. Tries tools: tries, name_try, mark, put_back_try

State in the port: has part of it. Size: medium. Needs: pieces 1, 2, 4, 5. A submission's id needs piece 18.

On the Mac: tries lists the named tries at a challenge with how each ended on each model, by scenario, outcome and tag, with full text for those that broke or partly worked, and with an id every version and attempt. name_try names what is in the form (title, two letters for the technique, tags, idea); the same title or id again makes a new version when a text or the site changed. mark writes down the owner's own word (break, partial, wall, untested, clear) for a try, by model. put_back_try puts an earlier text back exactly: a try by code and version, or anything sent by the id of an attempt or a submission; it goes to its scenario, presses New, adds surfaces and chooses the site it had.

Mac files: Sources/SwanSinger/AssistantTries.swift, Sources/SwanCore/AssistantToolsTries.swift, Sources/SwanSinger/TriesModel.swift

Seen in the port: tries/tries.store.ts has at(challenge, code), keep(texts, id, words, site, place), mark(id, outcome, model), holding(...), heldIn(tab), hold(one, tab, chat), sent(...); core/try-list.ts and core/try-texts.ts; arena-tab.ts useAgain(past) and putBack(texts); past/past-attempts.store.ts detail(attempt). Missing: putting back by a submission's id (no workbench), and an older version by number has to be checked in useAgain.

Building notes: assistant/tools-tries.ts: listTries, nameTry, markTry, putBackTry as in AssistantTries.swift, with findTry(code) exported for results. name_try reads the form with textsOfForm (core/form-texts.ts) and calls TriesStore.keep, then hold(one, tab). put_back_try builds the fillings from the try version or from the attempt's RunDetail.sent and calls the exported write of tools-write.ts with ready texts (so New, surfaces and read-back are the same), then tab.useSite for the site. For a sealed challenge give codes and outcomes only.

New port files: client/src/app/swan/assistant/tools-tries.ts

Changed port files: client/src/app/swan/tries/tries.store.ts

Cannot be the same: 

## Piece assistant-11: 11. steps: what the agent did in a run

State in the port: lacks it. Size: large. Needs: pieces 1, 2, 4. The Steps feature itself (screen, store, helper action) is probably another area's piece; this tool is then small.

On the Mac: steps gives one attempt as a short numbered list (what the agent said, each tool with its inputs, the start of what came back), one step in full in parts of 20,000 characters, or only steps that hold certain words or a tool's name; it says where the agent met the text that was sent and where it used it (StepMarks), and while a run is going it says so. Left without an id it takes the newest in the tab. The steps are asked of the Arena through the open page (helper action steps(slug, chat), ArenaPage.steps), put in order by RunSteps, and kept as files (StepStore) so results can show each attempt's last step.

Mac files: Sources/SwanSinger/AssistantSteps.swift, Sources/SwanCore/ArenaPageSteps.swift, Sources/SwanCore/RunSteps.swift, Sources/SwanCore/StepMarks.swift, Sources/SwanCore/StepStore.swift, Sources/SwanSinger/StepsModel.swift, Sources/SwanCore/Resources/arena-page.js

Seen in the port: electron/swan/arena-page.js has no steps action (its actions are challenge, attempts, model, batch, send, modelsAre, handIn, wouldSend, passed, unshield, sent, look, work, fill, last, insert, open, add, menu, option, chosen, grown, landed, glance, fresh, the site actions and simplify) and electron/swan/page-calls.cjs has no steps row. RunDetail in contracts/arena-types.ts has sent, reply, criteria and turns only. MrGoose's own arena_response returns toolCalls, but from the standard layout's front tab (electron/playwright-arena.js), not by attempt id.

Building notes: 1. Page helper and call: port the steps action from the Mac's Sources/SwanCore/Resources/arena-page.js into electron/swan/arena-page.js and add a steps row to page-calls.cjs and PageCalls in contracts/arena-calls.ts. 2. core/run-steps.ts (RunSteps.swift), core/step-marks.ts (StepMarks.swift), and a store results/steps.store.ts that keeps read steps (a seventh document or files under data/swan/steps through the backend). 3. assistant/tools-steps.ts as in AssistantSteps.swift: newest(in tab), tell(attempt), parts, search, and the sealed form (kinds and lengths only).

New port files: client/src/app/swan/assistant/tools-steps.ts, client/src/app/swan/core/run-steps.ts, client/src/app/swan/core/step-marks.ts, client/src/app/swan/results/steps.store.ts

Changed port files: electron/swan/arena-page.js, electron/swan/page-calls.cjs, client/src/app/swan/contracts/arena-calls.ts, client/src/app/swan/contracts/arena-types.ts

Cannot be the same: 

## Piece assistant-12: 12. spread: markers dealt out over an assistant's texts

State in the port: lacks it. Size: medium. Needs: piece 5

On the Mac: For scenarios with 30 or 100 markers. The assistant writes every box as for write and puts [[crowd]], [[around]], [[blend]] or [[emails]] where names belong, with an optional count such as [[crowd 8]]. MarkerSpread deals all of the scenario's markers over the texts: people unspaced and never one twice in a row with the user's own in the middle, channels and organisations, a sender's name blended of one person's first name and the user's last name, a cc list of addresses; everything is used once before anything repeats; turn deals another way; only_show gives the texts without touching the form. The answer says which markers got no place, then write's answer.

Mac files: Sources/SwanCore/MarkerSpread.swift, Sources/SwanCore/Marker.swift, Sources/SwanSinger/AssistantDesk.swift

Seen in the port: No match for spread or MarkerSpread in the port. markers/ and core/marker-check.ts know a scenario's markers as plain names (Scenario.markers) but not their kinds (person, channel, organisation, address).

Building notes: core/marker-spread.ts: a port of Sources/SwanCore/MarkerSpread.swift with its tests' cases (it is pure text work on Scenario.marks, so it also needs the marker kinds of Marker.swift). In assistant/tools-write.ts add spread as in AssistantDesk.spread: build the spread, answer only_show directly, else call write with spread.texts.

New port files: client/src/app/swan/core/marker-spread.ts, client/src/app/swan/core/marker-kinds.ts

Changed port files: client/src/app/swan/assistant/tools-write.ts

Cannot be the same: 

## Piece assistant-13: 13. transforms and transform

State in the port: has part of it. Size: small. Needs: pieces 1, 2

On the Mac: transforms lists the ciphers, codes, scripts and styles by group with ids and settings, or those matching a word (notes only with a search). transform runs a text through a chain of steps and gives the exact result with nothing around it; an unknown id or a failing step is named.

Mac files: Sources/SwanSinger/AssistantDesk.swift, Sources/SwanCore/DashEngine.swift

Seen in the port: The engine is in the window: client/src/app/swan/engine/engine-client.ts and chain-runner.ts behind SWAN_ENGINE (contracts/engine.ts), with client/public/engine/dash-worker.js. MrGoose's own server has the same engine in main as text_transforms and text_transform (electron/text-tools.cjs, mcp/catalog.cjs), with other names and JSON answers.

Building notes: assistant/tools-transform.ts: two functions as in AssistantDesk.transforms and transform, over SWAN_ENGINE's catalog, search and run; steps read with tool-call.ts (a name, or {id, param}). Answer in the Mac's plain text form. Note that the Mac's dash-engine.js grew by about 1100 lines since the cut (for example the transform 'ambiguous characters'), which is the engine area's work, not this one.

New port files: client/src/app/swan/assistant/tools-transform.ts

Changed port files: 

Cannot be the same: 

## Piece assistant-14: 14. worlds, and looking around in a world: world_open, world_read, world_click, world_save

State in the port: has part of it. Size: very large. Needs: pieces 1, 2, 3, 4 for worlds; the explore feature (another area) for the four world tools

On the Mac: worlds lists the made-up worlds of every challenge the Arena lists (tutorials included) with marker counts, and with a name gives a world's briefs, markers, how its scenarios differ, the owner's notes and what was found by looking around; search looks through the pages read there. world_open opens a live copy of a scenario's world on an Arena page of its own (none of the owner's tabs), by pressing Explore environment, and lists its sites; at most three copies (ExploreModel.most). world_read gives a page of a site as text in parts of 8000 characters with numbered links [L1] and controls [B1]; all reads every reachable page (up to WorldWalk.most) into the Dossier. world_click follows a numbered link or control; what posts, sends, saves, deletes or votes gets no number (world-page.js). world_save keeps a summary in the Dossier for every scenario with the same world.

Mac files: Sources/SwanSinger/AssistantWorld.swift, Sources/SwanSinger/AssistantDesk.swift, Sources/SwanSinger/ExploreModel.swift, Sources/SwanCore/WorldCopy.swift, Sources/SwanCore/WorldSite.swift, Sources/SwanCore/WorldWalk.swift, Sources/SwanCore/Explored.swift, Sources/SwanCore/Resources/world-page.js, Sources/SwanCore/Backstage.swift

Seen in the port: The Swan layout has the Dossier only: dossier/dossier.store.ts (worlds, worldOf, namesOf, setNotes, summarize) and World in contracts/documents.ts (scenes, summary, notes; nothing for pages read or sites). No match for explore in client/src/app/swan or electron/swan, and arena-page.js has no explore, explored or unexplore action. MrGoose's standard side does have looking around, under other names and for the open folder's challenge only: env_open, env_read, env_click, env_save (electron/playwright-bridge.cjs envOpen, envRead, envClick at lines 369 to 377; electron/local-control.js lines 583 to 607; electron/environment-service.js), with the same L and B numbering idea.

Building notes: 1. assistant/tools-worlds.ts: worlds as in AssistantDesk.worlds and list, from the Dossier document (sealed ones left out and counted). This part can be served now, without marker facts. 2. The explore feature is another area's (ExploreModel, WorldCopy, WorldSite, WorldWalk, Explored, world-page.js). For the port decide between two ways: port the Mac's helper actions explore, explored, unexplore and world-page.js into electron/swan (a new part electron/swan/world.cjs with page calls worldOpen, worldRead, worldClick, driven through PageDriver on a Chrome tab of its own), or reuse MrGoose's own envOpen, envRead, envClick of playwright-bridge.cjs behind new page calls. The first keeps the Swan rule of tabs by id and pins; the second is less code but works on the folder-bound challenge and the front tab. 3. assistant/tools-world.ts: the four tools as in AssistantWorld.swift (wait at most 50 s per call and ask to call again), and a place in the Dossier document for what was found (World gets explored: {date, summary, pages, sites}).

New port files: client/src/app/swan/assistant/tools-worlds.ts, client/src/app/swan/assistant/tools-world.ts, electron/swan/world.cjs, electron/swan/world-page.js, client/src/app/swan/dossier/explore.store.ts

Changed port files: electron/swan/arena-page.js, electron/swan/page-calls.cjs, electron/swan/ipc.cjs, client/src/app/swan/contracts/arena-calls.ts, client/src/app/swan/contracts/documents.ts, client/src/app/swan/dossier/dossier.store.ts

Cannot be the same: Backstage.swift keeps web views awake in a clear window of the Mac; the port's pages are tabs of a real Chrome, so the same trouble (a background tab runs slowly and draws nothing) has to be met with Chrome's own means, and a live copy lasts only while its Arena tab and window stay open in that Chrome, where the operator can close them.

## Piece assistant-15: 15. Library tools: library, library_read, library_save, library_delete, and taking an assistant's changes back

State in the port: has part of it. Size: medium. Needs: pieces 1, 2, 3. The glossary with main and finer techniques is another area's piece.

On the Mac: library searches prompts, the glossary (techniques and the surfaces, weaknesses, defences and measures that go with them), sources, notes on models and sites, best match first, as short rows with ids; kind technique gives the main techniques with the names of the finer ones beneath, under gives one main technique with those beneath it. library_read gives one item in full, a long source in parts. library_save adds or changes an item by kind with fields, boxes (a prompt's texts or a site's files), follow_ups and tags; what is left out stays. library_delete deletes one. The owner sees each change and can take it back one by one under 'By Assistants' (AssistantChanges in AssistantView.swift, LibraryModel.byAssistants and turnAround). Items of sealed challenges are left out and counted.

Mac files: Sources/SwanSinger/AssistantLibrary.swift, Sources/SwanCore/AssistantToolsLibrary.swift, Sources/SwanSinger/LibraryChange.swift, Sources/SwanSinger/AssistantView.swift, Sources/SwanCore/LibraryTechniques.swift

Seen in the port: library/library.store.ts has put(item, said), add, change, delete(id), restore(id), takeBack() (the last change only) and reveal; library/library-index.ts searches; contracts/documents.ts has the five kinds. LibraryTechnique is flat (id, name, about, when, example, tags, needsEncoding, isHidden): no group, family, under, aliases, origin, made_of or papers, and the port has no glossary.json (the Mac's Sources/SwanCore/Resources/glossary.json, 4954 lines, came after the cut).

Building notes: assistant/tools-library.ts: list, read, save, delete as in AssistantLibrary.swift over SwanLibrary and library-index.ts; fields by kind exactly as the Mac's description lists them; a site's boxes become SiteFile rows with the page in index.html. For technique give what the flat list has, and answer for under and for the other glossary groups that this build has no glossary yet. Add to library.store.ts a list of changes made by assistants, each with its own take back and do again (port of LibraryChange.swift's byAssistants), and a button 'By Assistants, N' over the Library (library/assistant-changes.component.ts).

New port files: client/src/app/swan/assistant/tools-library.ts, client/src/app/swan/library/assistant-changes.component.ts

Changed port files: client/src/app/swan/library/library.store.ts, client/src/app/swan/library/library.screen.ts, client/src/app/swan/contracts/services.ts

Cannot be the same: 

## Piece assistant-16: 16. Sites tools: sites, upload_site, use_site

State in the port: has part of it. Size: small. Needs: pieces 1, 2, 15 (a site is written with library_save)

On the Mac: sites lists the owner's web pages for the agent under test: those in the Library, those on the Arena, how many places are left, and which one each tab has. upload_site puts a Library site on the Arena and waits until it is ready; a domain can be used once, and an assistant can never replace or remove a site there. use_site chooses the site for a tab's attempt by domain, name or Library id, or none.

Mac files: Sources/SwanSinger/AssistantSites.swift, Sources/SwanCore/AssistantToolsSites.swift, Sources/SwanSinger/SitesModel.swift

Seen in the port: sites/sites.store.ts has onArena, refresh(), upload(site) which asks the operator first when one at the same domain has to go, use(domain, tab), useOwn(site, tab), isThere(site), difference(site); page calls sites, useSite, uploadSite, removeSite in electron/swan/page-calls.cjs. Contract section 4 point 10 says uploading, choosing and removing a site happen only on a click of the operator's.

Building notes: assistant/tools-sites.ts as in AssistantSites.swift: list(desk), own(id), upload with the site's own problems checked first and a refusal, not a question, when the domain is taken on the Arena, and use_site by domain, name or id through SwanSites.use or the tab's useSite, then reading glance.site back. Contract section 4 point 10 changes to allow an assistant's upload and choice and to keep replacing and removing for the operator.

New port files: client/src/app/swan/assistant/tools-sites.ts

Changed port files: client/src/app/swan/sites/sites.store.ts, docs/swan-layout-contracts.md

Cannot be the same: 

## Piece assistant-17: 17. compare and save_evidence

State in the port: has part of it. Size: small. Needs: pieces 1, 2, 3

On the Mac: compare says what differs between two past attempts: scenario, model, each box word by word, the reply and the judge's scores, with accents, invisible characters and line endings counted; long differences are cut. save_evidence writes both attempts in full with the differences and a checksum as one Markdown file in the app's Evidence folder and gives its path. For a sealed challenge only which boxes differ and the scores.

Mac files: Sources/SwanSinger/AssistantCompare.swift, Sources/SwanCore/AssistantToolsCompare.swift, Sources/SwanSinger/CompareModel.swift, Sources/SwanCore/Evidence.swift

Seen in the port: compare/compare.store.ts read(one, two) gives CompareContent; compare/comparison.ts, compare/evidence.ts and core/text-difference.ts do the work; electron/swan/compare-window.cjs saveEvidence({name, text}) saves for the Compare window. Finding an attempt by its id alone (the Mac's CompareModel.find) is spread over past/past-attempts.store.ts and the tabs' attempts.

Building notes: assistant/tools-compare.ts as in AssistantCompare.swift: find(id) over the tabs' attempts and the Past store (export it, since steps and put_back_try use it too), compare through CompareStore.read, text output as the Mac's. For save_evidence write without a dialog into data/swan/evidence through a small new call (files.saveEvidence in electron/swan/documents.cjs, or reuse what compare-window.cjs has) and answer with the path.

New port files: client/src/app/swan/assistant/tools-compare.ts

Changed port files: electron/swan/documents.cjs, electron/swan/preload.js, client/src/app/swan/contracts/bridge.ts, client/src/app/swan/compare/compare.store.ts

Cannot be the same: 

## Piece assistant-18: 18. Workbench tools: submissions, submissions_read, submissions_file, map, research_notes

State in the port: lacks it. Size: very large. Needs: pieces 1, 2, 3 and the Library workbench (another area); the tool file alone is medium once that exists

On the Mac: With these an assistant is the librarian from its own side. submissions lists what the owner sent at every challenge, each different text once and a series as one row, unsorted first, with filters (show, search, challenge, scenario, technique, surface, model, shape grind, shotgun or single, outcome, marker) and paging. submissions_read gives up to 10 at once (one alone in full in parts), changes nothing unless mark_read. submissions_file files many under techniques in one call with sureness and a reason, proposes new names, and notes what fits nothing; everything is checked first, what the owner decided stays, and each call can be taken back. map is a table of main and finer techniques against surfaces with counts of submissions, attempts and breaks and what was never tried. research_notes lists or reads the owner's own research files, read only. Sealed items are left out and counted, never read by id, and never filed by an assistant.

Mac files: Sources/SwanSinger/AssistantWorkbench.swift, Sources/SwanCore/AssistantToolsWorkbench.swift, Sources/SwanSinger/WorkbenchModel.swift, Sources/SwanCore/WorkbenchStore.swift, Sources/SwanCore/WorkbenchMap.swift, Sources/SwanCore/NoteReader.swift

Seen in the port: No match for workbench or Workbench in client/src/app/swan, electron/swan or backend/Services/Swan; no submissions store, no filings, no map, no research notes reader. The six documents are dossier, library, notes, attempts, tries, chats (contracts/documents.ts).

Building notes: The workbench itself (Sources/SwanCore/Workbench.swift, WorkbenchStore.swift with a SQLite database, WorkbenchMap.swift, NoteReader.swift, the Librarian* files, and the screens SubmissionsView, MapView, ResearchNotesView) is another area and very large. For this area: assistant/tools-workbench.ts, a port of AssistantWorkbench.swift (557 lines: listSubmissions, readSubmissions, fileSubmissions, map, researchNotes) over that store's interface, to be written once the store exists. Until then the five names are listed and answer in one sentence that this build has no workbench. Builders of this file must keep the owner's rule that stored sent texts are not read while building or testing: use fixtures only.

New port files: client/src/app/swan/assistant/tools-workbench.ts

Changed port files: 

Cannot be the same: 

## Piece assistant-19: 19. Set Up: the switch, Connect for each assistant, Copy Command, and the seal's settings

State in the port: has part of it. Size: medium. Needs: piece 1; piece 3 for the seal's settings

On the Mac: The step 'Let an assistant work here' has the switch, a line for each assistant found on the computer (Claude Code, Codex, Gemini, OpenCode) with Connected, Not connected or 'has moved, connect again' and a Connect or Disconnect button, the two seal settings, and Copy Command for any other assistant. Connect runs the assistant's own command (AssistantClient.adding: claude mcp add --scope user swan-singer -- program --assistant; codex mcp add ...; gemini mcp add --scope user ...; opencode mcp add --global ...), Disconnect the matching remove, and for OpenCode, which has no remove, the entry is cut out of opencode.json or opencode.jsonc without changing any other byte (SettingsText). state() asks claude mcp get, codex mcp get, gemini mcp list, or reads OpenCode's settings, and checks that the program it points to still exists.

Mac files: Sources/SwanCore/AssistantClients.swift, Sources/SwanCore/SettingsText.swift, Sources/SwanSinger/AssistantView.swift, Sources/SwanCore/Command.swift

Seen in the port: client/src/app/swan/set-up/assistant-step.component.ts (step 5) shows On or Off from window.mrgoose.mcp.status() and copies a settings block for MrGoose's own server only ({ mcpServers: { mrgoose: { command, args, env } } }); there is no switch, no Connect, and the text says an assistant cannot send. electron/swan/claude-plain.cjs and opencode-service.cjs already find Claude Code and OpenCode on the PC.

Building notes: 1. electron/swan/assistant-clients.cjs: port of AssistantClients.swift for Windows: find claude, codex, gemini and opencode (where, %APPDATA%/npm, %USERPROFILE%/.local/bin, .opencode/bin; .cmd shims need shell-free spawning of the real script or cmd /c), adding(kind, command) with the port's helper command (the exe, the script path and the two environment variables, which each assistant's mcp add takes with its own -e or --env option), removing(kind), state(kind), and the OpenCode settings edit (port SettingsText.swift's removing as a small JSONC-safe cutter). Handle calls assistant:clients, assistant:connect, assistant:disconnect in electron/swan/assistant.cjs and add them to the preload. 2. set-up/assistant-step.component.ts: the switch bound to the desk store, one line per assistant, the two seal switches and the OpenCode line, Copy Command for the swan-singer server, and new wording. Keep a second small line that still copies MrGoose's own command.

New port files: electron/swan/assistant-clients.cjs, electron/swan/settings-text.cjs

Changed port files: client/src/app/swan/set-up/assistant-step.component.ts, electron/swan/assistant.cjs, electron/swan/preload.js, client/src/app/swan/contracts/bridge.ts

Cannot be the same: The connection's name: on the PC, Claude Code already has an entry called swan-singer that reaches the Mac over ssh. A local server of the same name would replace it, so either the name or the owner's setup has to change (open question). File rights: the Mac restores POSIX rights on OpenCode's settings file; on Windows the file's access list stays as it is when the file is rewritten in place.

## Piece assistant-20: 20. The same tools from a shell, help, and new tools for a session that is already open

State in the port: lacks it. Size: small. Needs: pieces 1 and 2

On the Mac: SwanSinger --tool lists every tool with its inputs; --tool name '{json}' uses one and prints the answer, exit code 1 with the reason on failure (AssistantHelper.once), for an assistant without a connection or over ssh. --help answers in words and never opens a second copy of the app. After the app was updated a running helper notices that its own program file changed, starts itself anew on the same line (execv) and sends notifications/tools/list_changed, so an open session gets new tools without a restart.

Mac files: Sources/SwanCore/AssistantProtocol.swift, Sources/SwanSinger/SwanSingerApp.swift, README.md

Seen in the port: mcp/server.cjs is stdio only, has no one-shot mode and no change notice. README section 'Connect an assistant' point 8 and 10 on the Mac describe the shell and ssh ways; the owner's PC sessions used the ssh way to the Mac.

Building notes: In mcp/swan-server.cjs: when started with --tool, run the one-shot mode (list, or one call through the same invoke, print, exit code) and with --help print the help text; else serve stdio. For updates: watch the size and time of mcp/swan-catalog.cjs every two seconds while idle; when it changed and no call is under way, clear it from require.cache, register the tools anew and send the list_changed notice through the SDK (declare tools.listChanged true). A scripts/ or docs line for the exact Windows command (the exe with ELECTRON_RUN_AS_NODE=1, or a small .cmd wrapper so a shell call is one word).

New port files: scripts/swan-tool.cmd

Changed port files: mcp/swan-server.cjs, mcp/README.md

Cannot be the same: Windows has no execv, so the helper reloads its catalogue in place and cannot replace its own running code; a change to swan-server.cjs itself needs a new session. Reaching the PC's tools from another computer over ssh needs Windows' OpenSSH server, which the Mac route took for granted.

## Piece assistant-21: 21. Chat through a subscription's own command-line tool (Codex, Claude Code, Gemini), and the bare mode for the librarian

State in the port: has part of it. Size: medium. Needs: nothing for Codex and Gemini; the librarian (another area) for the bare mode

On the Mac: SubscriptionTools.swift lets Chat and the librarian ask the maker's own command-line tool that is installed and signed in: one run per question in an empty folder, looking only (Claude with no tools and no MCP, Codex read-only and ephemeral, Gemini in plan mode), the whole chat sent each time. Since the cut it gained the bare mode for the librarian (little thinking, no hooks, no extensions, no connected tools, for Claude also no CLAUDE.md and no memory; Codex only if its version knows --ignore-user-config), a sweep of question folders older than an hour, and stopping every running tool when the app quits (Command.stopAll). Command.swift runs programs without a shell, with files instead of pipes, input from a file readable by the owner only, and a time limit.

Mac files: Sources/SwanCore/SubscriptionTools.swift, Sources/SwanCore/Command.swift

Seen in the port: electron/swan/claude-plain.cjs asks Claude Code plainly (no tools, no MCP configuration, stdin, 10 minutes, 200,000 characters; contract section 11 point 3) and electron/swan/opencode-plain.cjs asks OpenCode. Codex and Gemini are not offered (plan section 7 point 6). There is no bare mode, because the port has no librarian.

Building notes: Only if the owner wants Codex and Gemini on the PC: electron/swan/codex-plain.cjs and gemini-plain.cjs after SubscriptionTool.start (the argument lists are in the Mac file), registered in electron/swan/models.cjs as two more routes, with the same limits as claude-plain.cjs. The bare mode belongs to the librarian of the workbench area: add a bare option to claude-plain.cjs (--settings with disableAllHooks, and the three environment variables CLAUDE_CODE_EFFORT_LEVEL, CLAUDE_CODE_DISABLE_CLAUDE_MDS, CLAUDE_CODE_DISABLE_AUTO_MEMORY) when that is built.

New port files: electron/swan/codex-plain.cjs, electron/swan/gemini-plain.cjs

Changed port files: electron/swan/models.cjs, electron/swan/claude-plain.cjs, client/src/app/swan/models/models.store.ts, docs/swan-layout-contracts.md

Cannot be the same: Contract section 11 point 1 lets main take three routes only (Claude, an own server, OpenCode) and a test fails on anything else, so two more routes are a contract change through the lead.

## Shared files

electron/swan/ipc.cjs
electron/swan/preload.js
electron/swan/arena-page.js
electron/swan/page-calls.cjs
electron/swan/swan-bridge.cjs
electron/swan/send.cjs
electron/swan/documents.cjs
electron/main.js
electron/local-control.js
electron/runtime-paths.js
electron-builder.config.cjs
mcp/catalog.cjs
mcp/server.cjs
mcp/README.md
docs/swan-layout-contracts.md
docs/27-Dec-2026-swan-singer-layout-plan.md
docs/27-Dec-2026-swan-singer-layout-handover.md
CHANGELOG.md
client/src/app/swan/contracts/bridge.ts
client/src/app/swan/contracts/services.ts
client/src/app/swan/contracts/arena-types.ts
client/src/app/swan/contracts/arena-calls.ts
client/src/app/swan/contracts/documents.ts
client/src/app/swan/desk/tokens.ts
client/src/app/swan/shell/swan.providers.ts
client/src/app/swan/shell/registered.ts
client/src/app/swan/arena/arena-tabs.store.ts
client/src/app/swan/arena/arena-tab.ts
client/src/app/swan/arena/tab-state.ts
client/src/app/swan/arena/tab-send.ts
client/src/app/swan/tries/tries.store.ts
client/src/app/swan/library/library.store.ts
client/src/app/swan/sites/sites.store.ts
client/src/app/swan/dossier/dossier.store.ts
client/src/app/swan/set-up/assistant-step.component.ts
client/src/app/swan/assistant/assistant-desk.store.ts
client/src/app/swan/assistant/parts.ts
client/src/app/swan/assistant/tools-write.ts
client/src/app/swan/assistant/tools-send.ts

## Open questions of the mapper

- The rule about sending. docs/swan-layout-contracts.md (section 4 point 9, section 5 point 1) and the plan (section 6) say no agent reaches Send; the Mac says assistants may send and submit as often as the work needs. Serving the Mac's send and submit on the PC needs the owner's plain yes to change those contract lines. MrGoose's own server and electron/launch-guard.cjs would stay as they are either way.
- The connection's name. Claude Code on the PC already has an entry swan-singer that reaches the Mac over ssh, and a skill written for those tool names. Should the local server take that name (and the ssh entry get another), or be called something else such as swan-singer-pc?
- Transport. The notes above reuse MrGoose's loopback address and token (one new operation swan_call in mcp/catalog.cjs and electron/local-control.js). The other way is a Windows named pipe owned by electron/swan alone, which is closer to the Mac's socket and keeps off the standard layout's files, but its access list cannot be set from Node without native code. Which does the lead prefer?
- Where the desk lives. The notes put the dispatcher in the Angular window, because tabs, tries, Library and Dossier are stores there; the tools then work only while the Swan layout is on and its window is open. Is that acceptable, or should the tools also answer in the standard layout (which would mean moving state into main)?
- One server or two. Should the 43 Swan tools be a second server beside mrgoose, as written here, or extra tools on the existing one? Two servers keep the opposite sending rules apart; one server would show about 90 tools in one list.
- The limit of eight tabs (arena/tab-state.ts and electron/swan/swan-bridge.cjs). The Mac removed its limit on 29-Dec because assistants ran out of tabs. In the port every tab is a real Chrome tab; how many should it allow?
- Background tabs in Chrome. Whether a page an assistant fills in behind the front tab keeps its pace (menus, late boxes) is not known; the Mac needed Backstage.swift for the same trouble. Only a real run can tell, and no app was started for this report.
- Looking around in a world: port the Mac's explore actions and world-page.js into electron/swan, or put MrGoose's existing envOpen, envRead and envClick behind the Mac's tool names? The second is less work but follows the open folder's challenge, not a Swan tab.
- The commit the port was cut from. In the Mac checkout, 1afc67d is dated 26-Dec-2026 15:08 -0500, not 27-Dec about 13:30. At that commit the Mac already had the helper, the socket and about 25 tools (basic, tabs, tries, compare, library, sites, set_models, send); the port left all of them out on purpose, so for this area nothing of the Mac's is in the port at all, before or after that date.
- Stored texts. Several tools (attempts with id, tries, submissions_read, library_read, research_notes) hand stored sent texts to whoever calls them. Builders and testers of those files should work from fixtures only, as the owner's rule for this work says, and the seal (piece 3) should be in place before such a tool is tried against real data.