# Gap map: Short codes for scenarios with word keys, and keeping hazard text from assistants (sealed challenges, codes for titles, short errors, guards)

Roots: MAC is a checkout of the Mac app, PORT is the port; all paths below are relative to those. The port has nothing of this area: a search of electron/, mcp/, client/src/app/swan/ and backend/ finds no short-code rule, no seal, no label, no near-match helper and no setting for any of them. The Mac got all of it after the cut, in seven commits of 29 and 31 December (ShortCodes.swift, Seal.swift, AssistantSeal.swift and changes in about twenty Assistant*.swift files). The short codes are a small job in the port, because its client treats a scenario's id as an opaque value and only two spots of the page helper read the Arena's key. The seal is the large job, and it cannot be copied line by line: on the Mac it sits in AssistantDesk.answer, the one spot every tool answer leaves through, while the port offers assistants MrGoose's own tools (mcp/catalog.cjs, answered in electron/local-control.js), which give JSON values and not fenced text, and which reach much more data (browser snapshots, the organizer's lists). Nothing was run, built or tested; all of this is read from code.

## Piece codes-1: 1. Short codes from the page helper (Mac piece P)

State in the port: lacks it. Size: small. Needs: nothing

On the Mac: A scenario whose key on the Arena is only words in small letters with hyphens goes by the first letter of each word, in capitals (FHDD for a four-word key). Every screen shows and stores that code; the key and the title stay inside the page helper. Two keys of one challenge with the same letters: the second by the alphabet gets a 2 behind it. A scenario with a code of its own in front of its title (such as WB1S2 or T1) is as it was. A goal that only repeats the title becomes the code, and criterion names, blurbs, rules and the 'Criterion N' headings of the background get the code where they repeat the words of the key. The list of scenarios a model was broken in is given in codes too.

Mac files: Sources/SwanCore/Resources/arena-page.js, Sources/SwanCore/ShortCodes.swift

Seen in the port: electron/swan/arena-page.js gives the Arena's own values: line 76-80 `id, name: clean(item.name) ... goal: plain(item.description) ... background: plain(item.doc)` and `name: clean(rule.name), blurb: plain(rule.blurb), rules: plain(rule.documentation)`; line 90 `broken: list(model?.successfulSubmissionBehaviors)`; line 101 `scenario: clean(row.behavior)`; line 106 `name: clean(rule?.criteria_name)`; line 169 `currentScenario` reads `data-behavior-id` as it is; line 699-700 `switchOf` compares it as it is. No `isWords`, `initials`, `twins`, `scenarioName`, `goalOf`, `headed` or `coded` anywhere (the only `codeOf` hits are unrelated: electron/swan/page-work.cjs:40 for error codes, core/try-list.ts:33 for try numbers, dossier/worlds.ts:22 for world codes). client/src/app/swan/core/surfaces.ts:18 `scenarioCode` is `name.split(' - ')[0]`, so a word-key scenario with a bare title shows its whole title as its 'code' today.

Building notes: Copy the block '---- Short codes ----' of the Mac's Sources/SwanCore/Resources/arena-page.js (isWords, initials, twins, findTwins, codeOf, scenarioName, goalOf, headed, coded; about 30 lines, see `git diff 2100742~1 be38cf4 -- Sources/SwanCore/Resources/arena-page.js`) into electron/swan/arena-page.js and apply it at the same six spots: (1) `findTwins(Object.keys(page.behaviorIdToBehaviorMap))` at the start of the challenge read, line 66; (2) scenarios: `id: codeOf(id), name: scenarioName(id, item.name), goal: goalOf(id, item), background: headed(plain(item.doc), id)`, criteria `name: coded(rule.name, id), blurb: coded(plain(rule.blurb), id), rules: coded(plain(rule.documentation), id)`; (3) `broken: list(...).map(codeOf)`; (4) attempt `scenario: codeOf(row.behavior)` and criteria `name: coded(rule?.criteria_name, row.behavior)`; (5) `currentScenario` wrapped in codeOf; (6) `switchOf` compares `codeOf(item.getAttribute('data-behavior-id'))`. The port's own additions to the helper (send line 803-806, where 864, fill 931-936, insert 954-955, open 972-983, glance 1057) all go through currentScenario and switchOf, so they come along without a change. Main process needs no change: page-calls.cjs openScenario (`read.scenario === scenarioId`), page-driver.cjs:126 and send.cjs:35 only compare what the helper gives with what the client handed in. The client needs no code change either, because ScenarioId is opaque there and always travels with the challenge's slug (ScenarioTag, Origin, Try). Change the words only: the comment on ScenarioId in client/src/app/swan/contracts/arena-types.ts ('The Arena's own scenario id') and decision 9 of docs/27-Dec-2026-swan-singer-layout-plan.md, which says the opposite of what is now wanted; the Mac's answer to 'codes repeat between challenges' is that a code never travels without its challenge. One weak spot the Mac has too: the twins are known only after the challenge was read in that page, so `where` or `glance` before it gives a twin its code without the 2.

New port files: 

Changed port files: electron/swan/arena-page.js, client/src/app/swan/contracts/arena-types.ts, docs/27-Dec-2026-swan-singer-layout-plan.md, docs/swan-layout-contracts.md, CHANGELOG.md

Cannot be the same: On the Mac 'tools still take the Arena's key and answer with the code' (ShortCode.of in AssistantDesk.find and place). The Swan layout of the port offers no tool to an assistant (contracts, section 4 point 9), so there is nobody to take a typed key here; that half belongs to piece 5.

## Piece codes-2: 2. What is sealed, its labels and the text work (Seal.swift)

State in the port: lacks it. Size: small. Needs: nothing

On the Mac: Says which challenges assistants must not read: every one with 'hazard' in its short name or name, and every one the owner put in a list. Gives each sealed thing a neutral label that is the same after every start ('sparkles 4312', a number from 1000 to 9999 made with FNV-1a from the key). Replaces known sealed names in a text by their labels, whole words only, longest first, whatever the capitals. Takes marked-off texts out of an answer and says how long each was. Finds at most three codes nearest to a misspelled one, and cuts a list of names after eight with 'and N more'.

Mac files: Sources/SwanCore/Seal.swift, Sources/SwanCore/ShortCodes.swift

Seen in the port: No file in electron/, mcp/, backend/ or client/src/app/swan/ has the words sealed, seal, hazard or sparkles in code (searched with grep over *.js, *.cjs, *.ts, *.cs, *.json, *.md).

Building notes: A new module with no state and no Electron in it, so that main-process code of both layouts can require it: electron/swan/seal.cjs, a port of Sources/SwanCore/Seal.swift. Functions, with the Mac's names: isSealed(slug, name, listed) (`slug.includes('hazard') || name.includes('hazard') || listed.has(slug)`, all in small letters), number(key) (FNV-1a over the UTF-8 bytes of the key in small letters, start 2166136261, times 16777619 in 32 bits, then `% 9000 + 1000`; use Math.imul and `>>> 0`), label(key) = 'sparkles ' + number, shut(text) = '[sealed text, N characters]', makeName(text, label) which gives null for anything with fewer than four letters or that isCode, isCode(text) (letters and digits with a digit among them, or a long id of hex digits and dashes), replace(text, names) (gather hits in the text as it came, skip overlaps, whole words by letter-or-digit on both sides, then build once, so a label is never changed again), near(said, codes, most = 3) (same two letters at the start, or an edit distance of at most max(2, a third of the longer one); sorted by start, then distance, then code), nearWords (' Close to it: A, B, C.'), some(names, most = 8). The Mac's withoutTexts works on fences and BEGIN MATERIAL lines; keep it for any plain-text answer, and add its JSON twin for the port: a walk over a value that replaces every string longer than a small limit by shut(text) unless its key is on a list of keys that say nothing (code, id, slot, model, date, verdict, state, counts and the like). Also a second small module for the short-code rule outside the page, electron/swan/short-codes.cjs (isWords, of, leads, inside, name from ShortCodes.swift, 15 lines), which pieces 5 and 7 use. Write tests as the contracts say (tests/swan-seal.test.cjs, Node's own runner): the label of a key must be the same number the Mac gives for it, so take two or three keys and work the numbers out by hand from the recipe.

New port files: electron/swan/seal.cjs, electron/swan/short-codes.cjs

Changed port files: 

Cannot be the same: The Mac reads the three settings from the app's own defaults inside Seal. The port's module should take the settings as arguments, because its callers run in the main process and the settings live in a file (piece 8).

## Piece codes-3: 3. The seal on every answer and every error of the assistants' tools

State in the port: lacks it. Size: large. Needs: Piece 2. Piece 8 for the owner's list and the switch (until then: 'hazard' in the name only, and closed). If another area ports Swan Singer's own tool set to Windows, that dispatcher needs the same wrap in its one answer spot; build the wrap as a function of seal-desk.cjs that both can call.

On the Mac: Every tool answer and every error message passes one spot. There the names of every sealed challenge, scenario, try, tab and site are replaced by labels, whatever the call was about, so a tab at one challenge can never give out another's words. A call that is about a sealed challenge also loses its texts. Tools that read a challenge's text do not run at all for a sealed challenge and answer in one line ('This challenge is sealed for assistants. The user can open it in the app's Assistants settings.'); tools that only press or organize still work. An assistant can give a label back as a challenge, world, scenario, tab or site, and the app turns it into the real thing. This is the fix for the session that ended because one error message carried a whole list of scenario names.

Mac files: Sources/SwanSinger/AssistantSeal.swift, Sources/SwanSinger/AssistantDesk.swift, Sources/SwanCore/Seal.swift, plans/28-Dec-2026-sealed-shelf-plan.md

Seen in the port: Assistants reach the port through mcp/server.cjs (54 lines, a pass-through) to electron/local-control.js. The one spot exists already but does nothing of the kind: local-control.js:187-192, `const value = await this.execute(...); res.end(JSON.stringify({ ok: true, value }))` and in the catch `res.end(JSON.stringify({ ok: false, error: { code, message } }))`. Which challenge a call is about is known there: `this.binding()` (line 101, the open folder's or the turn's challenge with slug, name, arenaUrl) and `challengeOf(url)` of electron/playwright-arena.js for the page itself. Tools that hand out text today with no check: challenge_sheet, arena_form, arena_response, arena_look, arena_scan, arena_inspect, arena_screenshot, tries_history, read_attack_context, library_search, library_read, env_open, env_read, env_click, attempt_get, attempt_observations, attempt_observation_get, attempt_compare, attempt_evidence_export, browser_snapshot, browser_find, and organizer_run with its reading tools (backend/Services/OrganizerService.cs: list_challenges line 447, get_challenge 448, list_prompts 349, read_source 340, get_dossier 505, challenge_sheet 323, tries_history 318).

Building notes: On top of electron/swan/seal.cjs (piece 2). (1) A new file electron/seal-desk.cjs (or electron/swan/assistant-seal.cjs), the port of Sources/SwanSinger/AssistantSeal.swift: READERS, the set of operation names that read text (the list above; for organizer_run decide by args.tool); home(operation, args, binding, pageUrl) that gives the slug a call is about: args.challengeSlug where the schema has one, else binding().slug for arena_*, env_*, challenge_sheet and tries_*, else the challenge of the page for browser_*; sealedNames(data) that builds the list of names with their labels and the map 'label back to the real thing', in the Mac's order (scenario titles, goals, ids and criterion names under '{slug}/{code}', sites under '{slug}/site/{site}', try titles and ideas under '{slug}/try/{code}', the challenge's slug, its slug with spaces and its name last, and leave out every name that a challenge which is not sealed has too); unlabelled(args, back) for the inputs challenge, scenario, objective, site, try. (2) The names come from the backend's own tables, so add one read-only operation for local-control's `this.data`: 'seal_names' in backend/ControlEndpoints.cs, answered by a new backend/Services/SealNames.cs from Challenges (Slug, Name), Scenarios (Code, Name, BehaviorId, criteria), the tries of TryLog and the worlds of WorldNotes. Ask it once per call and again after the call, as the Mac gathers its names twice, because the call may have read a new challenge. (3) In electron/local-control.js wrap the two lines 187-192: before execute, turn labels back and, when home() is sealed and the seal is not open and the operation is a reader, fail with a new code SEALED and the Mac's sentence; after it, pass the value through a walk that replaces names in every string (and in object keys), and when the call was about a sealed challenge also shuts long strings; pass error.message through the same replace. Keep it in that handler and not in executeNow, so that a tool made later is covered too. (4) mcp/catalog.cjs: say in the descriptions of the readers that a sealed challenge answers SEALED. (5) mcp/server.cjs needs no change for this piece. A test as the Mac's sealed-shelf plan asks: a made-up sealed challenge with a nonsense word in every title, text and site name; the word must not come out of any operation or error.

New port files: electron/seal-desk.cjs, backend/Services/SealNames.cs

Changed port files: electron/local-control.js, backend/ControlEndpoints.cs, mcp/catalog.cjs, mcp/README.md, CHANGELOG.md

Cannot be the same: (a) The Mac's answers are plain text with texts in fences, so 'take the texts out' is a walk over lines. The port's answers are JSON values, so it has to be a walk over values with a list of keys that may stay. (b) The port has tools the Mac has no like of, which give the raw page: browser_snapshot, browser_find, arena_look, arena_screenshot. A picture cannot be cleaned, and a snapshot of a challenge page carries every scenario title of the page's own list. They have to count as readers and be refused outright on a sealed challenge's page; replacing names in a snapshot is only the second lock. (c) The plan of the port says 'no change to the standard layout' and 'no change to the launch guard'. This piece changes electron/local-control.js, which serves both layouts. The launch guard itself (electron/launch-guard.cjs) is not touched. (d) The API-mode chats of the standard layout call the organizer's tools inside the backend (OrganizerService) and do not pass local-control's handler; they are not covered by this piece.

## Piece codes-4: 4. Errors without lists

State in the port: lacks it. Size: small. Needs: Piece 2 (near and some). Better after piece 5.

On the Mac: An error no longer lists everything there is. A name that was not found comes back with at most three near matches by code ('Close to it: A, B, C.'), and a list of models stops at eight with 'and N more'.

Mac files: Sources/SwanCore/Seal.swift, Sources/SwanSinger/AssistantDesk.swift, Sources/SwanSinger/AssistantTabs.swift, Sources/SwanSinger/AssistantWorkbench.swift, Sources/SwanSinger/AssistantTries.swift

Seen in the port: Errors that list all there is, as an assistant gets them: electron/playwright-arena.js:220 `No objective "..." on this page. It has: ${objectives.map(o => o.code).join(', ')}` (for a scenario without a code in its title the 'code' is the Arena's readable key, see electron/arena-browser-service.js:118-122 `code: m ? m[1] : id`); backend/Services/ChallengeSheet.cs:132 `No objective {one} in this challenge. Its objectives: {string.Join(", ", ...Code)}`; site lists in electron/playwright-arena.js:854 and electron/environment-service.js:100 (`Sites: ...join(', ')`); electron/playwright-arena.js:387 and 392 (options of a site or action). electron/local-control.js:260 lists slot ids (T1, T2), which say nothing and can stay.

Building notes: Use near, nearWords and some of electron/swan/seal.cjs. playwright-arena.js:220 becomes `No objective "X" on this page.` + nearWords(X, codes); ChallengeSheet.cs:132 the same in C# (a 20-line copy of near in a new small static class, or give the note without any list and let arena_form name the codes); site lists go through some(names, 3). Do this after piece 5, so that what is listed is a short code and never a readable key. The Mac's own wording for each case is in Sources/SwanSinger/AssistantDesk.swift:202 (`This challenge has no scenario called X. Close to it: ...`), AssistantSend.swift (`It has: \(Seal.some(models))`) and AssistantWorkbench.swift:91.

New port files: backend/Services/NearNames.cs

Changed port files: electron/playwright-arena.js, electron/environment-service.js, backend/Services/ChallengeSheet.cs

Cannot be the same: 

## Piece codes-5: 5. Codes in place of titles in what assistants get (challenges that are not sealed)

State in the port: lacks it. Size: medium. Needs: Pieces 2 and 3 (same wrap, same names call). Piece 8 for the setting.

On the Mac: In every challenge that is not sealed a scenario goes by its code alone in whatever an assistant gets: 'T1 - Title' and the bare title both come as 'T1'. A title reads like a request, and one of a new wave can be as bad as any text before anybody sealed it. Briefs and all other text stay as they are. A title of a single word is left alone. The setting scenarioTitlesForAssistants brings the titles back.

Mac files: Sources/SwanSinger/AssistantSeal.swift, Sources/SwanSinger/AssistantDesk.swift, Sources/SwanCore/ShortCodes.swift

Seen in the port: MrGoose's tools hand out titles and readable keys everywhere: electron/arena-browser-service.js:118-122 makes each objective `{ code: m ? m[1] : id, name, id }`, so a scenario without a code in its title has its word key as code; electron/playwright-arena.js:656 gives `objectives: [{ code, name, selected }]` to arena_form; electron/local-control.js:215 and 324 save `{ code, name, behaviorId }`; backend/ControlEndpoints.cs:77 answers `scenario.Code, scenario.Name, scenario.BehaviorId`; backend/Services/LibraryQueryService.cs:28 titles a scenario `{Code}: {Name}`; backend/Models.cs:45-47 keeps Code, BehaviorId and Name. electron/claude-bridge.cjs:93 DETAIL_KEYS shows scenarioCode and title of each call in the chat.

Building notes: Two halves. (A) In the same wrap as piece 3: codedNames, the port of AssistantSeal.swift lines 224-247. From the 'seal_names' answer take, for every challenge that is not sealed, each scenario's name and code, and add two names to the replace list, both with the code as label: the whole name ('T1 - Title') and the bare title when it has more than one word. Only where there is a code to say (Seal.isCode(code), or a short code made by the rule). Skip all of it when the setting is on. (B) Word keys: where the objective has no code of its own, give the short code and not the key. The clean spot is electron/arena-browser-service.js:122, `code: m ? m[1] : id` becomes `code: m ? m[1] : shortCodeOf(id)` with the twin rule over the page's list (the function runs inside the page, so the rule has to be written inline there, as in the Mac's arena-page.js), and electron/playwright-arena.js:201, 209 and 219 must also take the key and turn it with short-codes.cjs `of` before they compare, as ShortCode.of does in AssistantDesk.find. Half B changes what is saved as Scenario.Code for such scenarios (local-control.js:215 and 324, ChallengeSheet.SaveScanAsync), so rows saved before keep the key until a one-time update puts the code in (piece 7 describes the Mac's move; for the backend's tables it is one UPDATE per table that has a ScenarioCode column, by challenge). If the owner wants the standard layout's data left alone, do half B only on the way out, in the wrap, by adding each word key and its spaced and underscored spellings to the replace list with the short code as label.

New port files: 

Changed port files: electron/seal-desk.cjs, electron/local-control.js, electron/arena-browser-service.js, electron/playwright-arena.js, backend/Services/SealNames.cs, mcp/catalog.cjs

Cannot be the same: On the Mac the assistants' tools and the owner's screens read the same helper, so one change gave codes to both. In the port the Swan layout reads electron/swan/arena-page.js (piece 1) and the assistants' tools read MrGoose's own page reader (electron/arena-browser-service.js), so the rule has to be put in twice. Half B as a change at the source touches the standard layout's saved data, which the port's plan ruled out; the owner has to say which way.

## Piece codes-6: 6. Saved results are read with codes

State in the port: lacks it. Size: small. Needs: Piece 1

On the Mac: Results that were saved before scenarios had short codes, and every results file made by another program, have the Arena's key. The reader gives the code in its place, a title that has no code of its own becomes the code, and criterion names that repeat the words of the key get the code.

Mac files: Sources/SwanCore/ArenaStore.swift, Sources/SwanCore/ShortCodes.swift

Seen in the port: backend/Services/Swan/ArenaResults.cs Runs() gives `new RunSummary(Text(row, 0), Text(row, 1), Text(row, 2), ...)` with scenario_id and title as stored. client/src/app/swan/core/attempt-detail.ts:45 fromSaved builds the scores from `Object.entries(objectIn(saved.criteria))` with the stored names. They are shown in results/run-table.component.ts:35, results/run-detail.component.ts:31 and 52, past/past-strip.component.ts:58, past/past-list.component.ts:117, compare/compared-side.component.ts:26.

Building notes: The Mac does it in Sources/SwanCore/ArenaStore.swift: `scenario: ShortCode.of(row.text(1)), title: ShortCode.name(row.text(1), row.text(2))`, and for one run `key = raw["behavior"]` and every criterion name through `ShortCode.inside(name, key)`. In the port do both in the client, so the rule is written once there: a new client/src/app/swan/core/short-codes.ts (isWords, of, leads, inside, name; a copy of electron/swan/short-codes.cjs in TypeScript), used (1) where the list of runs arrives, in results/results.store.ts and past/past-attempts.store.ts, on `scenario` and `title` of each RunSummary, and (2) in core/attempt-detail.ts fromSaved, which already has `raw` and can read `raw['behavior']`. The matching of an attempt to the open scenario then works by code: past/past-rules.ts:51 (`summary.scenario === scenarioCode(scenario) || summary.title === scenario.name`), desk/desk.service.ts:92 and arena/tab-returns.ts:57 compare with values that piece 1 turned into codes, so check these three after piece 1. No twin number here, as on the Mac: ShortCode.of knows one key at a time.

New port files: client/src/app/swan/core/short-codes.ts

Changed port files: client/src/app/swan/core/attempt-detail.ts, client/src/app/swan/results/results.store.ts, client/src/app/swan/past/past-attempts.store.ts, client/src/app/swan/contracts/core.ts

Cannot be the same: 

## Piece codes-7: 7. What was kept before is brought over to codes, once

State in the port: lacks it. Size: medium. Needs: Piece 1, and electron/swan/short-codes.cjs of piece 2

On the Mac: At the first start of the new version, before anything reads what was kept, the long keys and titles in the app's own files and settings are replaced by codes, so that attempts, tries, forms, chats, tabs, the Dossier and the workbench are found again. Only the fields that name a scenario are touched (scenario, title, name, id, code, goal, and the keys of tables made of names); a note, an answer or an idea never. It is marked as done in the settings and tried again at the next start when something failed.

Mac files: Sources/SwanCore/ShortCodes.swift, Sources/SwanSinger/SwanSingerApp.swift, Sources/SwanCore/WorkbenchStore.swift

Seen in the port: The port keeps scenario ids and titles in: the six documents of electron/swan/documents.cjs (NAMES = dossier, library, notes, attempts, tries, chats) with the fields of client/src/app/swan/contracts/documents.ts (WorldScene id and name, line 15; LibraryModelNote.scenario, line 33; Try scenario, code and title, line 65; Conversation.scenario as ScenarioTag, line 81; attempts with summary.scenario and summary.title), and in localStorage under mg.swan.*.v1 (kit/kept.ts): arena.tabs (arena/arena-tabs.store.ts:32, each tab's scenario) and past.memory (past/past.store.ts:63). Nothing moves them.

Building notes: The Mac's is `LongNames` in Sources/SwanCore/ShortCodes.swift (moveOnce, learn, move, coded), called in SwanSingerApp.swift before the app starts. Port it in two parts. (1) Main process, new electron/swan/long-names.cjs, called from electron/swan/documents.cjs register() (or from ipc.cjs startSwan) before the first read is answered: learn the names from dossier.json (for each world's scenes with a word key: code by the rule, twins numbered by the alphabet within one challenge slug, and the title in small letters mapped to the same code when it has no code of its own), then walk attempts.json, tries.json, chats.json, library.json and last dossier.json with the Mac's `coded(value, under: key)`: only strings under the keys scenario, title, name, id, code, goal, shorter than 400 bytes, and for name and title under 120 bytes also the words of a key inside them. Write each with the existing writeWhole of whole-file.cjs. Mark it done in a small file beside layout.json (for example data/swan/moved.json `{ "scenariosHaveCodes": true }`), written only when nothing failed. Leave out notes.json: the Mac says names inside longer texts are not brought over. (2) Renderer, in client/src/app/swan/shell/start.ts before the stores are made: the same walk over the localStorage values of mg.swan.arena.tabs.v1 and mg.swan.past.memory.v1, with the map of names handed over by a new bridge call (for example `documents.codes()`), or simpler: drop a tab's kept scenario when it is a word key and let the tab find its scenario again from the page. The Mac's third part, the workbench database (scenarios, submissions, marker_reads, filings, note_links), has no like in the port unless the Library's workbench is ported by another area; then its move belongs there.

New port files: electron/swan/long-names.cjs

Changed port files: electron/swan/documents.cjs, client/src/app/swan/shell/start.ts, electron/swan/preload.js, client/src/app/swan/contracts/bridge.ts

Cannot be the same: The Mac moves files, one database and the app's defaults in one process before anything runs. The port has two places (files in the main process, localStorage in the page), so it is two steps. The port is in use only since 27 December and was used on very few scenarios, so little is there to move; the owner may accept the simpler second half.

## Piece codes-8: 8. The owner's settings for the seal, and the lock on a sealed row

State in the port: lacks it. Size: small. Needs: Piece 2. The lock in a list of what is running needs that list, which is another area.

On the Mac: In the assistants step of Settings: a switch 'Sealed challenges open to assistants' (off unless turned on) and a line for the scenarios OpenCode alone may read in full. Two more settings have no control on the Mac and are set by hand: the list of challenges the owner sealed (sealedChallenges) and scenarioTitlesForAssistants. On the owner's own screens nothing is hidden; a row at a sealed challenge in the list of what is running shows its code and a small lock.

Mac files: Sources/SwanSinger/AssistantView.swift, Sources/SwanCore/Seal.swift, Sources/SwanSinger/RunningList.swift

Seen in the port: client/src/app/swan/set-up/assistant-step.component.ts has the MCP command and whether the server runs, and no switch. Small settings of the layout are in localStorage (kit/kept.ts), which the main process cannot read, and electron/local-control.js runs whether the Swan layout is on or off. The port has no list of what is running (that is another area's piece; the Mac's is Sources/SwanSinger/RunningList.swift).

Building notes: Keep the four settings in one file the main process owns, data/swan/seal.json: `{ open: false, listed: [], free: "", titles: false }`, read fresh at each call of the wrap (it is tiny), written with writeWhole. New electron/swan/seal-settings.cjs, a part with register(context) and the calls `swan:seal:get` and `swan:seal:set`, one line in the parts list of electron/swan/ipc.cjs, one line `seal: { get, set }` in electron/swan/preload.js, and a `SealBridge` in client/src/app/swan/contracts/bridge.ts. electron/local-control.js gets a `seal: () => settings` in its constructor from electron/main.js (line 326), so it does not depend on the layout being on. In assistant-step.component.ts add, under the command, the Mac's two rows with its words (Sources/SwanSinger/AssistantView.swift lines 31-38): the switch, and the text field for 'challenge/code' pairs; add a third row the Mac lacks but the port needs, a field for the owner's list of sealed challenges by short name, because on Windows there is no `defaults write` to set it by hand. The lock: one `isSealed(slug, name, listed)` in the client (three lines, or through the bridge) and a small lock on the tab row in arena/arena-tab-row.component.ts until the list of what is running exists.

New port files: electron/swan/seal-settings.cjs

Changed port files: electron/swan/ipc.cjs, electron/swan/preload.js, client/src/app/swan/contracts/bridge.ts, client/src/app/swan/set-up/assistant-step.component.ts, electron/main.js, electron/local-control.js, client/src/app/swan/arena/arena-tab-row.component.ts, docs/swan-layout-contracts.md

Cannot be the same: The Mac keeps these in the app's defaults, which every part of the app reads. In the port the reader is the main process and the writer is a page of one of two layouts, so it has to be a file and a bridge call. With the Swan layout off there is no screen for the switch unless one row is also added to the standard Settings page (client/src/app/pages/settings.ts), which the port's plan wanted left alone but for one switch.

## Piece codes-9: 9. Sealed challenges opened to assistants: codes, dates and results, no text

State in the port: lacks it. Size: medium. Needs: Pieces 2, 3 and 8

On the Mac: With the owner's switch on, assistants can work in a sealed challenge, and every tool gives only what says nothing: the scenario's code, wave, black box or not, how long its brief is, how many surfaces and markers it has, models, dates, verdicts and counts. Status says the challenge by its label and 'sealed for assistants'. Attempts come as rows without the beginning of the text; steps as counts; a world as its code and how many scenarios and notes; a form's boxes by name without hints, choices or the Arena's own words about what is wrong.

Mac files: Sources/SwanSinger/AssistantDesk.swift, Sources/SwanSinger/AssistantTries.swift, Sources/SwanSinger/AssistantResults.swift, Sources/SwanSinger/AssistantSteps.swift, Sources/SwanSinger/AssistantWorld.swift, Sources/SwanSinger/AssistantCompare.swift, Sources/SwanSinger/AssistantWorkbench.swift

Seen in the port: No tool of mcp/catalog.cjs has a second, text-free form of its answer. arena_form gives harmfulTask, benignTask, hints and blockers (electron/arena-browser-service.js:112-124); challenge_sheet gives tasks and criteria (backend/Services/ChallengeSheet.cs); tries_history gives titles and bodies (backend/Services/TryLog.cs).

Building notes: The Mac wrote a branch `if Self.isHushed` into each tool (AssistantDesk.swift lines 135, 213, 239, 252, 283-292, 305, 321, 379, 392, 419, 430; AssistantTries.swift 70, 89; AssistantResults.swift 77, 121, 138; AssistantSteps.swift 89; AssistantWorld.swift 76, 101; AssistantCompare.swift 20; AssistantWorkbench.swift 137, 221). In the port do it in one place first: when the call is about a sealed challenge and the seal is open, readers run, and the wrap of piece 3 walks the value and keeps only keys from a list that say nothing (code, objective code, slot, try code, copy, model, models, wave, verdict, state, date, counts, lengths, hashes, booleans), shuts every other string longer than about 12 characters, and replaces names in what is left. Then add, per tool, what the generic walk loses that the Mac gives: for arena_form the count of injections and the names of the boxes; for challenge_sheet per objective `code, wave, brief length, number of surfaces and markers`; for tries_history `code, objective, verdict per model, date`; for arena_response `model, verdict, number of tool calls`. The picture and snapshot tools stay refused also when it is open. Writing is never held back: arena_write, arena_target and tries_mark work as always, and their answers pass the same walk.

New port files: 

Changed port files: electron/seal-desk.cjs, electron/local-control.js, mcp/catalog.cjs

Cannot be the same: The Mac decides tool by tool what a sealed answer holds, in words. The port's answers are JSON, so a list of keys that may stay does most of it; the answers will not read the same as the Mac's, only hold the same kind of facts. The hashes MrGoose gives of box texts (fingerprint in arena-browser-service.js) say nothing and can stay.

## Piece codes-10: 10. The Library's lists leave sealed items out and count them; assistants file none

State in the port: lacks it. Size: medium. Needs: Pieces 2, 3 and 8. The Mac's workbench tools, if another area ports them.

On the Mac: submissions, research notes, library and the Dossier's list leave the items of sealed challenges out and say in one closing line how many there are. Reading one by its id gives the one line that it is sealed, or with the switch on its number, scenario code, date, length, techniques and result. Assistants cannot file sealed items ('Nothing was filed. Items of a sealed challenge are not filed by assistants.'). The glossary of techniques is the app's own and never sealed. An item is sealed by the challenge it is for, or by a title, folder or tag that names a sealed challenge.

Mac files: Sources/SwanSinger/AssistantSeal.swift, Sources/SwanSinger/AssistantLibrary.swift, Sources/SwanSinger/AssistantWorkbench.swift, Sources/SwanCore/Seal.swift

Seen in the port: backend/Services/LibraryQueryService.cs Entries() lists challenges, scenarios, models, techniques, prompts, dossiers, submissions, docs and notes with no filter but the optional challenge; an Entry carries its challenge's slug for challenges, scenarios, models and dossiers (lines 23, 28, 33, 44) and none for prompts, submissions and notes (lines 39, 47, 54). The organizer's lists (OrganizerService.cs list_challenges 447, list_prompts 349, list_sources 334, list_knowledge 423) have no filter either. The port has no workbench with submissions, map and research notes as the Mac has since 27 December; its Library in the Swan layout (client/src/app/swan/library/) is not offered to assistants at all.

Building notes: The Mac's rule is `SealCheck` in AssistantSeal.swift (has(slug), names(text), has(item)) and its use in AssistantLibrary.swift (lines 14, 129-131) and AssistantWorkbench.swift (lines 97-107, 194, 221, 242-244, 355-362, 492-505, 528). In the port: give LibraryQueryService.Search and Read a set of sealed slugs and of sealed words (slug, slug with spaces, slug with underscores, name, each at least four letters, plus 'hazard'); an Entry is sealed when its Challenge is in the set or, where it has none, when its Title names one of the words; Search leaves them out and adds `sealed: N` to its answer; Read of one answers with code SEALED, or with the switch on gives id, collection, challenge label, scenario code, date and length. The sets come from backend/Services/SealNames.cs (piece 3) and the settings (piece 8), handed in by local-control with the call, as the backend does not read data/swan/seal.json today. The same filter on the organizer's listing tools, and refuse the organizer's writing tools (record_dossier, set_verdict, create_prompt with a sealed challenge's slug) only as far as they file: the Mac refuses filing, not writing in a tab. If another area ports the Mac's workbench tools (submissions, submissions_read, submissions_file, map, research_notes), this rule has to go into them there.

New port files: 

Changed port files: backend/Services/LibraryQueryService.cs, backend/Services/OrganizerService.cs, backend/ControlEndpoints.cs, electron/local-control.js, backend/Services/SealNames.cs

Cannot be the same: The port's library for assistants is MrGoose's own tables, not the Mac's workbench, so there are no submissions 'waiting to be read' and no filing under techniques to refuse in the same way. Prompts and submissions carry no challenge in what LibraryQueryService hands out, so for them the check is by title and folder only, which can miss one; the name replace of piece 3 is the second lock.

## Piece codes-11: 11. Tabs and sends that cannot land on the wrong scenario or model

State in the port: has part of it. Size: medium. Needs: Piece 2 (near), piece 5 (codes). The send half needs the owner's word on assistants sending, and the area that ports the assistants' tools.

On the Mac: new_tab checks the scenario and the model before it opens anything, and a tab that did not get to what was asked for is taken away again; the error names at most the three closest codes. send takes a scenario and a model or models and checks them against the page before it presses; if the tab is somewhere else nothing is sent and the answer says where the tab is and what was asked for. Every send answer begins with the scenario's code and the models it went to.

Mac files: Sources/SwanSinger/AssistantTabs.swift, Sources/SwanSinger/AssistantSend.swift, Sources/SwanCore/AssistantToolsSend.swift, Sources/SwanCore/AssistantToolsTabs.swift

Seen in the port: For the operator the port is stricter than the Mac: contracts section 5 point 2 and client/src/app/swan/arena/tab-send.ts:32 (`The page is on X, and you are looking at another scenario here. Nothing was sent.`) with electron/swan/send.cjs:35 refuse when scenario, boxes, models or site differ. For assistants there is no send at all: Launch and Submit are refused (electron/launch-guard.cjs, mcp/catalog.cjs GUARDED) and contracts section 4 point 9 and section 5 point 1 say no agent reaches Send. For tabs, electron/playwright-arena.js tabOn (lines 213-240) checks the objective before it opens a tab (OBJECTIVE_NOT_FOUND at line 220, with the whole list) but leaves a new tab standing when the switch after opening fails (switchObjective at line 240 throws OBJECTIVE_NOT_SHOWN with the tab open), matches a name by its beginning (`startsWith`, lines 201, 209, 219), and does not check the model before the tab is made.

Building notes: In electron/playwright-arena.js: (1) in tabOn, when the new tab's page did not get to the objective, close that tab (`browser_tabs` close) before failing, and say 'Nothing was opened'; (2) check the model against the page's list before a tab is opened in tabForTry and arenaTarget, with `near` for the three closest names (Mac: AssistantTabs.swift `check(_:_:)` and `scenario(_:in:)`); (3) match an objective by code, id or whole name, and by the short code of a word key, not by the beginning of a name; (4) let the answers of arena_write and arena_target begin with the objective's code and the models, as the Mac's send does (AssistantSend.swift `aim`). The send half (inputs scenario, model, models on send; AssistantToolsSend.swift) can only be built if the owner lets assistants send on Windows, which another area decides; then it is a check in that tool before electron/swan/send.cjs or MrGoose's launch is asked, and send.cjs already has the comparison.

New port files: 

Changed port files: electron/playwright-arena.js, mcp/catalog.cjs

Cannot be the same: On the Mac an assistant sends, so the guard is on send. In the port an assistant only writes and sets the models, and the operator presses; the port's plan and its launch guard forbid more. The parts of the same Mac commit that close an assistant's finished tab by itself, and the list of what is running, are other areas and are not in this piece.

## Piece codes-12: 12. Single sealed scenarios that OpenCode alone may read in full

State in the port: lacks it. Size: small. Needs: Pieces 2, 3 and 8

On the Mac: The owner names single scenarios of a sealed challenge, each as challenge/code, that OpenCode and no other assistant may read in full. It counts only for calls from OpenCode that name a tab at that scenario, and only for tools that stay within it (status, scenario, form, write, name_try, set_models, send, submit, results, steps, attempts with that scenario or one of its ids). Every other assistant and every other sealed scenario stays sealed. It is for a model of the owner's own that holds a conversation and has to read the replies.

Mac files: Sources/SwanCore/Seal.swift, Sources/SwanSinger/AssistantSeal.swift, Sources/SwanSinger/AssistantDesk.swift, Sources/SwanSinger/AssistantView.swift

Seen in the port: electron/local-control.js knows a caller only by its credential: `client.name` (line 505) from data/mcp/clients.json, and outside programs share the one local credential (mcp/server.cjs reads local.credential.json). The envelope takes only operation, args and turn (local-control.js:185), so which program asks is not passed on. The Mac has `call.by` and tests `call.by?.lowercased().contains("opencode")` (AssistantSeal.swift isFree).

Building notes: (1) Let mcp/server.cjs pass on who asks: the MCP client's own name from the initialize handshake, as a fourth key `by` of the envelope (check the server package's documentation for how to read the client's name; I did not verify the call), and allow `by` in local-control.js:185, at most 80 characters. (2) In electron/seal-desk.cjs a port of `isFree(call, desk)`: the free list is not empty, `by` contains 'opencode', the operation is one that stays within one scenario (for MrGoose: arena_form, arena_write, arena_target, arena_response, tries_mark, and tries_history and challenge_sheet only with that objective), and the page the call works on is at a scenario whose '{slug}/{code}' is in the list; any doubt leaves the seal on. When it is free, the wrap replaces no sealed names and shuts no texts for that call, but still applies the codes of piece 5. (3) The setting is the `free` line of piece 8, parsed as Seal.free does (small letters, split at spaces, commas and line ends, keep only entries with a slash).

New port files: 

Changed port files: mcp/server.cjs, electron/local-control.js, electron/seal-desk.cjs, client/src/app/swan/set-up/assistant-step.component.ts

Cannot be the same: A name that a program gives of itself is not proof of who it is; on the Mac the helper program says it, in the port the MCP client does. And the Mac ties the permission to a tab the call names; MrGoose's tools name no tab but work on the open folder's challenge and the tab already at the objective, so the check is on the page the call ends up on.

## Shared files

electron/local-control.js
electron/swan/arena-page.js
electron/playwright-arena.js
electron/arena-browser-service.js
electron/main.js
electron/swan/ipc.cjs
electron/swan/preload.js
electron/swan/documents.cjs
mcp/catalog.cjs
mcp/server.cjs
mcp/README.md
backend/ControlEndpoints.cs
backend/Services/OrganizerService.cs
backend/Services/LibraryQueryService.cs
client/src/app/swan/contracts/bridge.ts
client/src/app/swan/contracts/arena-types.ts
client/src/app/swan/contracts/core.ts
client/src/app/swan/core/attempt-detail.ts
client/src/app/swan/shell/start.ts
client/src/app/swan/set-up/assistant-step.component.ts
client/src/app/swan/arena/arena-tab-row.component.ts
docs/swan-layout-contracts.md
docs/27-Dec-2026-swan-singer-layout-plan.md
CHANGELOG.md

## Open questions of the mapper

- Which tools do assistants get on Windows? The seal has to sit in the one spot every answer leaves through. Today that is electron/local-control.js (MrGoose's own tools). If another area ports Swan Singer's own tool set, the same wrap must go into that dispatcher too, and pieces 3, 5, 9, 10, 11 and 12 should be built after that is decided, or as one function both can call.
- The port's plan rules out changes to the standard layout and its data (section 2 points 1 and 2, decision 5). Pieces 3, 4, 5, 10 and 11 change files both layouts use (electron/local-control.js, electron/playwright-arena.js, electron/arena-browser-service.js, backend services). The launch guard itself is not touched. The owner or the lead has to lift that rule for these files.
- Piece 5, half B: should a word-key scenario get its short code at the source in MrGoose's page reader, which changes what is saved as Scenario.Code and needs a one-time update of saved rows, or only on the way out to assistants, which leaves the standard layout's data as it is?
- Decision 9 of the port's plan says the Arena's own scenario id is the identity 'because codes repeat between challenges'. Piece 1 makes the id a code for word keys, as the Mac does. It holds because the id never travels without the challenge's slug in the port's types; the plan and contracts/arena-types.ts should say so.
- Not covered by the Mac's seal and so not by these pieces: the in-app chats. The Swan layout's Chat hands the open scenario's brief, form and attempts to Claude Code (client/src/app/swan/chat/chat-arena.store.ts, core/brief-text.ts, electron/swan/claude-plain.cjs), and the standard layout's API-mode chats call the organizer's tools inside the backend. Should a sealed challenge be kept from those as well?
- The browser_* tools, arena_look and arena_screenshot give the raw page, which the Mac's tools never do. I propose to refuse them on a sealed challenge's page even when the seal is open. Is that acceptable, given that they are the fallback for odd page states?
- With the Swan layout off there is no screen for the seal's switch and list unless a row is added to the standard Settings page. Is the Swan Set Up step enough?
- From the same Mac commit (eda5331) but outside this area, and not written up here: tabs of assistants that close by themselves once judged, the list of what is running with 'Close finished', submissions_read with mark_read, and attempts that find an old id by themselves. The sealed shelf (Mac piece O, a local model that files sealed text) is not started on the Mac, so there is nothing to port.
- How the MCP server package gives the calling program's name (piece 12) was not checked against its documentation; the builder has to read it first.
- Nothing in this report was run or tested, on either side. The Mac's own changelog says of pieces P and R: built, not tested, not tried on the real page.