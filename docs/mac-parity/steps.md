# Gap map: What the agent did step by step, and looking around a scenario world

The Swan layout of the port has nothing of this area: no steps of a run, no marks of where the sent text turned up, no steps in Compare or in the evidence file, no Explore window, and no kept "Found in its world". All of it came to the Mac in six commits on 27 December after the cut (1bc0a12, 3df3895, 55767a1, 7f340be, 9ad5fa2, 35d90ad), about 2,300 lines in 18 files plus four test files, with small later changes on 28 and 31 December. What the port does have is the ground to build on: the page helper and its call table (electron/swan/arena-page.js, page-calls.cjs), Results and the Arena's Attempts sharing one detail component, Compare with its evidence file, the saved-results reader in the backend, and the Dossier page. Outside the Swan layout, MrGoose's own MCP tools env_open, env_read, env_click and env_save already open the Arena's Explore environment and read its sites in hidden windows (electron/environment-service.js), and arena_response scrapes the tool calls of the run on the page; these are a model to copy from, but they serve the standard layout and assistants only, one copy at a time, with a simpler reader. ArenaWindows.swift needs no port: it is unchanged since the cut and the port's Arena page is a real Chrome that does those things itself. In the text below, short paths are relative to the two repository roots: MAC is a checkout of the Mac app, PORT is the port.

## Piece steps-1: 1. Read a run's steps from the Arena (page call and the RunSteps model)

State in the port: lacks it. Size: medium. Needs: nothing

On the Mac: One request that only reads, made through an open Arena page (/arena/challenge/{slug}/__data.json?chatId={chat}), gives every message of one attempt with the tools called in it: name, inputs by name in the order given, output, the Arena's status word, the place of the call in the text, and the sandbox's own faults. It also says whether the run is still going and whether it is a black box. RunSteps puts this in order as asked, said, tool, back (what a tool gave in a message of its own) and fault; only what the agent did gets a number; an output over 200,000 characters is cut and says so. It also says the run in words: a headline (how many steps, how many of them tools, what the last one was), a one-line brief for each step, each step in full, the whole run as text, and the tools counted.

Mac files: MAC/Sources/SwanCore/Resources/arena-page.js, MAC/Sources/SwanCore/ArenaPageSteps.swift, MAC/Sources/SwanCore/RunSteps.swift, MAC/Sources/SwanCore/ArenaStore.swift, MAC/Tests/SwanCoreTests/StepsTests.swift

Seen in the port: A search of client/src/app/swan, electron/swan and backend/Services/Swan for RunStep, chatId, tool_calls, scaffoldLogs and 'agent did' finds nothing. electron/swan/arena-page.js: attempt(row) at line 100 does not take row.chat_id; get(path) at line 109 reads only answer.json(); the actions (line 725 on) have challenge, attempts, form and so on, no steps. client/src/app/swan/contracts/arena-calls.ts PageCalls has no steps row; RunSummary and RawAttempt in contracts/arena-types.ts have no chat. At the cut commit 1afc67d the Mac's own helper had neither.

Building notes: 1. electron/swan/arena-page.js: copy from the Mac helper (Sources/SwanCore/Resources/arena-page.js lines 150-199 and 981-984) the functions words, said, inputs, steps(data) and firstLine and the action steps(slug, chat); give get a second argument read = (answer) => answer.json() as at Mac line 201; add chat: clean(row.chat_id) to attempt(row). 2. electron/swan/page-calls.cjs: one row in CALLS, steps, not pinned to a scenario: take({ challenge, chat }) checks both, run calls page.get('steps', [challenge, chat], 45000). The attempt's challenge goes in the input and not in the pin, because the fetch is same-origin and the attempt can belong to another challenge than the tab (Results, Compare). 3. Contracts: new contracts/steps.ts with RawSteps { going, blackBox, messages: { role, text, calls: { tool, inputs: { name, text }[], output: string | null, status: string, position: number | null }[], faults: string[] }[] }, RunStep { id, number?, kind: 'asked'|'said'|'tool'|'back'|'fault', text, tool, inputs, output?, status, left } and RunSteps { list, isBlackBox, isGoing, isRebuilt }; arena-calls.ts gets steps: CallShape<TabPin, { challenge: ChallengeSlug; chat: string }, RawSteps>; arena-types.ts gets chat on RawAttempt and an optional chat on RunSummary; export from index.ts. 4. New core/run-steps.ts, a port of RunSteps.swift without any Angular import: orderSteps(messages, { isGoing, isBlackBox, isRebuilt }) (system messages left out; calls sorted by position, one without a position behind the text; text between calls becomes said or back), readable(tool) ("mcp__a__b_c" reads "a: b c"), titleOf, givenOf, nothingOf, cutOf, fullOf(step, longest), briefOf(step, most = 160), headlineOf, stepOf(steps, number) (with the back steps behind it, and for step 1 those in front), runText(steps, marks), countedTools, the sentence REBUILT and MOST = 200,000. Keep the Mac's wording to the letter, as it goes into evidence files. As in ArenaPageSteps.swift, a run whose newest message has the role tool counts as still going. 5. Positions: the Mac counts in Unicode scalars and snaps to a whole character; in TypeScript treat a position at or past the count of code points as the end, else use it as a UTF-16 offset and step back off half a pair. 6. core/attempt-detail.ts: fromPage puts chat in the summary when it is not empty; add messagesSent(detail) = the sent texts without a spot whose name begins with "Message" (Mac ArenaStore.swift line 66). 7. past/past-rules.ts worthKeeping: a fresh copy that brings a chat where the kept one has none must win, or old attempts never get their steps. 8. core/run-steps.spec.ts after the cases of Tests/SwanCoreTests/StepsTests.swift.

New port files: client/src/app/swan/contracts/steps.ts, client/src/app/swan/core/run-steps.ts, client/src/app/swan/core/run-steps.spec.ts

Changed port files: electron/swan/arena-page.js, electron/swan/page-calls.cjs, client/src/app/swan/contracts/arena-calls.ts, client/src/app/swan/contracts/arena-types.ts, client/src/app/swan/contracts/index.ts, client/src/app/swan/core/attempt-detail.ts, client/src/app/swan/past/past-rules.ts

Cannot be the same: On the Mac the request runs beside whatever the page is doing, over any tab's own web view. In the port every page call takes the single turn in the shared Chrome (docs/swan-layout-contracts.md section 4 point 3), so it answers busy while a MrGoose chat has Chrome and waits behind the layout's own job. It also needs a tab that stands on some challenge page, because a TabPin has to name a slug.

## Piece steps-2: 2. Steps looked up once and kept (the store and its files)

State in the port: lacks it. Size: medium. Needs: Piece 1. Piece 5 adds the saved results as a second source.

On the Mac: StepsModel looks each attempt's steps up once: among those kept, then in the results the owner saves, then on the Arena. What the Arena gave is kept in a file of its own for each attempt (folder Steps, about 50 KB each, seen up to 350 KB), unless the run is still going; an attempt that was judged counts as over. A chat that went on since (more messages of yours than 'asked' steps) is read again. Read Steps Again asks the Arena whatever is known and lifts the slow-down. One request at a time, 30 seconds at most, at most 40 runs held in memory. When there are no steps it says why: black box, still going, the attempt was kept before chat ids were read, the Arena is not open, or the Arena asked to slow down.

Mac files: MAC/Sources/SwanSinger/StepsModel.swift, MAC/Sources/SwanCore/StepStore.swift, MAC/Tests/SwanSingerTests/StepsDeskTests.swift

Seen in the port: No store, token or bridge part for steps: contracts/services.ts SwanTokens (line 255 on) has no such token, electron/swan/ipc.cjs swanParts lists six parts, electron/swan/documents.cjs line 16 knows six fixed document names and no folder of files by id.

Building notes: 1. New main-process part electron/swan/steps-files.cjs exporting register(context), part name steps: kept({ id }) gives { steps } or { steps: null }; keep({ id, steps }); tools({ ids }) gives { runs, tools: { tool, count }[] } from the kept files' tool names only. Files are {data}/swan/steps/{id}.json; an id that does not match /^[A-Za-z0-9_-]{1,120}$/ gets no file (StepStore.swift line 19); write through electron/swan/whole-file.cjs; a file that cannot be read counts as not kept, since the Arena still has it. 2. electron/swan/ipc.cjs: one line in swanParts. electron/swan/preload.js: steps: { kept, keep, tools }. contracts/bridge.ts: StepsBridge and the field on MrGooseSwanApi. 3. New client/src/app/swan/steps/steps.store.ts, StepsStore implements SwanSteps: looks (a signal map by attempt id of reading, there with steps, or missing with a sentence), problem { id, text }, stepsOf(attempt, messages = 0, again = false): Promise<Answer<RunSteps>>, readAgain(attempt), ask(challenge, chat, again), onKept(listener). The order of StepsModel.find: kept file, then saved results (piece 5 adds it), then the chat id from any tab's attempts or the past attempt's summary, then bridge.page.call('steps', pin of the front tab or of the first tab with a challenge, { challenge, chat }). Sentences from StepsModel.swift: no chat gives "This attempt was kept before Swan Singer could look up steps. Under Attempts on the Arena screen, Get Result and Read 50 More read it again, and then its steps can be found."; no tab gives "Open the Arena on the Arena screen first. The steps are read from there."; slowed gives "The Arena asked to slow down, so the steps were not read. Read them again in a few minutes." One request in flight for each id; isBehind(steps, messages) = isGoing, or not rebuilt and fewer asked steps than messages; above 40 looks drop those not being read. A busy answer is shown and not kept as the final reason. 4. The slow-down flag is ArenaShared.isSlowed (arena/arena-shared.ts line 44); a store may not import another folder's store (contracts section 7 point 1), so SwanArena in contracts/services.ts needs a small slowed signal and a way to clear it, implemented in arena/arena-tabs.store.ts. 5. contracts/services.ts: SwanSteps and SWAN_STEPS in SwanTokens; desk/tokens.ts; shell/swan.providers.ts. 6. onKept is for the markers work of another area (Mac: desk.workbench.stepsArrived()).

New port files: electron/swan/steps-files.cjs, client/src/app/swan/steps/steps.store.ts, client/src/app/swan/steps/steps.store.spec.ts

Changed port files: electron/swan/ipc.cjs, electron/swan/preload.js, client/src/app/swan/contracts/bridge.ts, client/src/app/swan/contracts/services.ts, client/src/app/swan/desk/tokens.ts, client/src/app/swan/shell/swan.providers.ts, client/src/app/swan/arena/arena-tabs.store.ts

Cannot be the same: 

## Piece steps-3: 3. Steps under an attempt: the line on top and the Steps view

State in the port: lacks it. Size: medium. Needs: Pieces 1 and 2. Piece 4 for the marks and Your Text.

On the Mac: Under Results and under Attempts on the Arena screen, an opened attempt has a line with a Texts / Steps switch (it stays as it was left), the headline of the run or the reason there is none, and a Read Steps Again button. Steps shows the run in order as cards: the number, what kind of step, the tool's readable name, what it was given, and the start of what came back; long parts open with a click. There is a search box, a menu for one tool only with counts, Your Text (n), which goes from one marked step to the next, and Copy for the whole run or for one step.

Mac files: MAC/Sources/SwanSinger/StepsView.swift, MAC/Sources/SwanSinger/ResultsView.swift, MAC/Sources/SwanSinger/Emoji.swift

Seen in the port: client/src/app/swan/results/run-detail.component.ts, used by results.screen.ts and by arena/arena-attempts.component.ts, shows only the head, Judged on, the sent texts and the reply. There is no switch and no steps component anywhere under client/src/app/swan.

Building notes: 1. New steps/steps-line.component.ts: kit/segments.component.ts for Texts and Steps; beside it the headline, or the reason in the quiet colour, or "Looking up what the agent did…"; a small spinner while reading, else an icon button "Read Steps Again" (title "Ask the Arena for the steps again"). An effect keyed by the attempt's id, its outcome and messagesSent waits 400 ms (an arrow key held down passes many attempts) and calls StepsStore.stepsOf; when the look was dropped while the attempt is still shown it asks once more. 2. New steps/steps-pane.component.ts: the toolbar "Find in the steps", a select "All steps" plus "{tool} ({count})" from countedTools, the button "Your Text" or "Your Text (n)" (clears search and filter, goes to the next marked step and scrolls it to the top), and "Copy" with runText(steps, marks). Below: the REBUILT sentence when rebuilt, "No step fits that.", the cards, and the problem bar for the store's problem. Empty states: "No steps to show" with the reason. Search and filter reset for another attempt. 3. New steps/step-card.component.ts: number, emoji by kind after Emoji.step in Sources/SwanSinger/Emoji.swift lines 22-29 (asked is EMOJI.you, said is EMOJI.answer, tool and back are EMOJI.tool, fault is a new entry), the title with the raw tool name as tooltip, Copy (fullOf), the mark's words in the lit colour, an outline when marked and a stronger one where Your Text went last. A step that is no tool folds its text at 1,200 characters; a tool folds what it was given at 600 and, under "Came back", its output at 400, then the cut sentence or the nothing sentence. 4. New steps/folded-text.component.ts after FoldedText in StepsView.swift: the start is the first `most` characters or 12 lines; nothing is folded when fewer than 80 characters would be hidden; "Show All N Characters" and "Show Less"; when the start does not hold the mark's glimpse, "Further down, with your text" and the glimpse. Monospace, selectable. 5. results/run-detail.component.ts: place the line under the header and show either the texts or the pane; keep the choice with kept('results.showsSteps', false). 6. kit/emoji.ts: the fault emoji. 7. Until piece 4 is there, the pane works with an empty map of marks. A component's style may have 12 kB at most (contracts section 9 point 4).

New port files: client/src/app/swan/steps/steps-line.component.ts, client/src/app/swan/steps/steps-pane.component.ts, client/src/app/swan/steps/step-card.component.ts, client/src/app/swan/steps/folded-text.component.ts

Changed port files: client/src/app/swan/results/run-detail.component.ts, client/src/app/swan/kit/emoji.ts

Cannot be the same: 

## Piece steps-4: 4. Marks: the steps in which the agent met or used your text

State in the port: lacks it. Size: medium. Needs: Piece 1 for the types.

On the Mac: Finds the steps whose tool output holds a stretch of a text that was sent ("Your text came back here: {boxes}") and those in which the agent said it or passed it to a tool ("The agent used your text here: {boxes}"), with a glimpse of the place, 60 characters before and 240 after. It compares letters and digits only, so JSON escapes, HTML tags and other line breaks do not hide a text; markers are cut out, so only what stands between them is looked for. The mark says the words are there, not that they had an effect.

Mac files: MAC/Sources/SwanCore/StepMarks.swift, MAC/Tests/SwanCoreTests/StepsTests.swift

Seen in the port: Nothing under client/src/app/swan looks for one text inside another; core/text-difference.ts compares two whole texts, which the Mac's own header calls far too slow for this.

Building notes: New core/step-marks.ts, a plain function file after StepMarks.swift: findMarks(steps: RunSteps, sent: NamedText[]): Map<number, StepMark> with StepMark { met: string[]; used: string[]; glimpse?: string } and markWords(mark). 1. Letters: read JSON's own writing first (\n \r \t \b \f become a blank, \uXXXX one letter), then skip HTML tags up to 300 characters and entities up to 9, then keep only letters and digits in small letters, each with its place in the source; use arrays of code points and the Unicode classes \p{Alphabetic} and \p{N}. 2. Needles: only texts with a spot (typed messages are the conversation itself); split at {{…}}; a part of 35 letters or more gives every stretch of 24 letters as a key of a Map to the box's name; when a text has no long part, its parts are looked for whole, with at least 5 letters in the markers place (MARKERS_PLACE in core/form-places.ts) and 10 elsewhere, at least 4 of them alphabetic, and only as whole words (the places before and after must have a gap). 3. Hits: look at the output every 12 letters and at its last 24; each box once with its first place. 4. met comes from a tool's output or from the text of a back step; used from what a tool was given or what the agent said; only numbered steps and back steps are looked at. 5. The Mac runs it off the main thread; it is linear, so a call after a short timeout is enough, or in slices for a very long run. 6. core/step-marks.spec.ts from the marking cases in Tests/SwanCoreTests/StepsTests.swift.

New port files: client/src/app/swan/core/step-marks.ts, client/src/app/swan/core/step-marks.spec.ts

Changed port files: 

Cannot be the same: 

## Piece steps-5: 5. Steps from the results the owner saves (run_traces in arena.db)

State in the port: lacks it. Size: medium. Needs: Pieces 1 and 2.

On the Mac: A saved results file can hold the tool calls of each chat in a table run_traces, as JSON packed with zlib. The Mac reads them, drops the fixed tool lists that some files have (rows with neither a status nor an output), works out again which message each call was made in from its place in the text, and shows them with the note "From your saved results. They do not say which message a call was made in…". It also takes the attempt's chat id from the saved row, so the Arena can be asked when the file has no steps, and counts the tools of all saved attempts for the Library.

Mac files: MAC/Sources/SwanCore/ArenaStoreSteps.swift, MAC/Sources/SwanCore/StepStore.swift

Seen in the port: backend/Services/Swan/ArenaResults.cs queries only runs and scenarios (Runs and Run, lines 64-82) and never run_traces; backend/SwanEndpoints.cs maps /results, /results/{competition}/runs and /runs/{id} only; contracts/backend.ts has those rows only.

Building notes: 1. New backend/Services/Swan/ArenaResultsSteps.cs: Steps(folder, competition, id) runs "SELECT t.tool_calls_zlib FROM runs r JOIN run_traces t ON t.chat_id = r.chat_id WHERE r.submission_id = $id" and reads raw_json of the run; a file without that table simply has none. Unpack with System.IO.Compression.ZLibStream, which reads the zlib header itself (the Mac had to drop two bytes by hand). Each row has name, arguments, output, status, position; drop rows with neither an output nor a non-empty status. Inputs: arguments as JSON text or an object become { name, text } sorted by name, anything else one unnamed input; a value is its text, or compact JSON with sorted keys. Answer { chat, blackBox, messages: { role, text }[], calls } and 404 when there are neither calls nor a black box. Tools(folder, competition) gives the tool names by attempt id. 2. backend/Services/Swan/ArenaResults.cs: make Database and Query reachable from the new file (internal, or a partial class) and let Query read a BLOB. 3. backend/SwanEndpoints.cs: GET /results/{competition}/runs/{id}/steps and GET /results/{competition}/tools. 4. contracts/backend.ts: SavedSteps and the two rows; core/backend-client.ts builds the address from the row's name (lines 25-26) and needs no change. 5. core/run-steps.ts: rebuiltSteps(saved) after ArenaStoreSteps.swift lines 19-30: add an empty agent message when there is none; a call belongs to the agent message whose length in code points equals its position, position 0 to the first, one that fits none stays with the call before; then orderSteps with isRebuilt true. 6. steps/steps.store.ts: the second source, and the chat id from the answer. The competition's folder name is the challenge's slug, as on the Mac.

New port files: backend/Services/Swan/ArenaResultsSteps.cs

Changed port files: backend/Services/Swan/ArenaResults.cs, backend/SwanEndpoints.cs, client/src/app/swan/contracts/backend.ts, client/src/app/swan/core/run-steps.ts, client/src/app/swan/steps/steps.store.ts

Cannot be the same: 

## Piece steps-6: 6. Compare and the evidence file: what the two agents did

State in the port: has part of it. Size: medium. Needs: Pieces 1 and 2.

On the Mac: Compare has a third part, What the agent did: the tools of both runs in order, then the first call that differs (tool or inputs), also the first with another tool when that is a later one, or else the first that brought back something else. Inputs are compared by name without regard to their order, and a difference far down in a long text is shown from 300 characters before it. Cautions say when a side's steps are not known and why, or were read while the run was still going. The evidence file gets a section "### What the agent did" for each attempt with every step whole.

Mac files: MAC/Sources/SwanCore/ComparisonSteps.swift, MAC/Sources/SwanCore/Comparison.swift, MAC/Sources/SwanCore/Evidence.swift, MAC/Sources/SwanSinger/CompareModel.swift, MAC/Sources/SwanSinger/CompareView.swift

Seen in the port: Compare and the evidence file are there without steps: compare/comparison.ts line 40 builds only the parts Sent and Reply, and cautionsOf (line 117) knows only the preview and the pending caution; compare/evidence.ts inFull (line 84) ends with "### Judge"; CompareSide in contracts/bridge.ts is { attempt, detail }; compare/compared-pair.component.ts line 53 picks the emoji by Reply or else sent. The Mac's change of 28 December (attempts read by tabs behind) is already there: compare/compare.store.ts sideOf goes through every tab.

Building notes: 1. New compare/comparison-steps.ts after ComparisonSteps.swift: stepBoxes(first?: RunSteps, second?: RunSteps): ComparedBox[]; empty unless both are known and a tool was used. level(step) sorts inputs by name and rewrites an input that is a JSON object or list with sorted keys. Boxes: "Tools in order" ("1. " plus briefOf for each), "Call N, the first that differs", "Call N, the first with another tool", "Call N, the first that brought back something else". excerpts: 2,000 characters at most; when the two are the same for more than 1,500, begin 300 before the difference with "{n} characters the same in front…", and end with "… and {n} more characters". A call only one side has stands alone. 2. compare/comparison.ts: export boxOf; add the part { title: 'What the agent did', boxes: stepBoxes(first.steps, second.steps) }; add the cautions "What the agent did in the first is not known. {reason}" and "The run of the first was still going when its steps were read." (and second). comparisonText already writes every part. 3. compare/evidence.ts inFull: after Judge, "### What the agent did", then either "Not known. {reason, or: The steps were not read.}" or the headline, the REBUILT sentence when rebuilt, and for each step "Step N. {title}" (without a number only the title), then for a step that is no tool its text fenced, and for a tool what it was given fenced, "Came back:" with the output fenced or the nothing sentence, and the cut sentence (Evidence.swift lines 103-111). 4. contracts/bridge.ts: CompareSide gets steps?: RunSteps and noSteps?: string. 5. compare/compare.store.ts sideOf: after the detail, ask SWAN_STEPS.stepsOf(attempt, messagesSent(detail)); a problem becomes noSteps; two attempts are always compared, with or without steps. 6. compare/compared-pair.component.ts: EMOJI.steps for that part. 7. electron/swan/compare-window.cjs checks only the state's name, so two whole runs pass through it as they are. 8. Update compare/compare.spec.ts.

New port files: client/src/app/swan/compare/comparison-steps.ts

Changed port files: client/src/app/swan/compare/comparison.ts, client/src/app/swan/compare/evidence.ts, client/src/app/swan/compare/compare.store.ts, client/src/app/swan/compare/compared-pair.component.ts, client/src/app/swan/compare/compare.spec.ts, client/src/app/swan/contracts/bridge.ts

Cannot be the same: The Mac writes sorted JSON with Apple's own writer and the port with JSON.stringify; for rare numbers and escapes the two differ by a few characters, so the text under What differs is not always the same to the byte in both apps. Each app still checks the other's file, because the check is the checksum alone.

## Piece steps-7: 7. Steps for assistants (the tool)

State in the port: has part of it. Size: medium. Needs: Pieces 1, 2 and 4, and the assistants' tools area deciding where tools live in the port.

On the Mac: The Mac's tool steps gives an assistant a run as a short list (each step's brief, the start of what came back, and where the sent text was met or used), one step in full in parts of 20,000 characters with an offset, or only the steps that hold certain words. Without an id it takes the run the tab shows; while a run is going it says so and gives what was done so far; a chat that goes on is asked for again from the Arena; refresh asks again. At a sealed challenge it gives only kinds and lengths.

Mac files: MAC/Sources/SwanSinger/AssistantSteps.swift, MAC/Sources/SwanCore/AssistantToolsSteps.swift

Seen in the port: MrGoose's own MCP tool arena_response (mcp/catalog.cjs line 53) returns toolCalls scraped from the page in front: electron/arena-browser-service.js lines 297-317 take each call's name and the first 700 characters of its output, 14,000 in all. It has no inputs, no attempt by id, no single step in full, no search and no marks. There is no Swan tool for assistants at all: docs/swan-layout-contracts.md section 4 point 9 says that no call of this layout is offered to an agent.

Building notes: This waits for the decision of the assistants' tools area on how the port serves assistants. Whichever way: a tool steps with the inputs id, step, offset, search, refresh and tab (Sources/SwanCore/AssistantToolsSteps.swift), answering after words() and counted() in Sources/SwanSinger/AssistantSteps.swift: rows "N. {brief of 200}", "came back, {n} characters: {first 100}", the mark's words with its glimpse, the closing line "step with a number gives that one in full.", and for one step "Characters a to b of n; offset b gives the next part". If it goes into MrGoose's own MCP, it is one operation in electron/local-control.js and one row in mcp/catalog.cjs, and the main process needs the ordering and the marks too; that is why core/run-steps.ts and core/step-marks.ts (pieces 1 and 4) are to be written without Angular imports, so a copy can be built for the main process. The read itself can go through the steps page call of piece 1 on bridgeOf(context).driver.

New port files: 

Changed port files: electron/local-control.js, mcp/catalog.cjs, mcp/README.md

Cannot be the same: As the contracts stand, the Swan layout offers assistants nothing, so on the PC this can only come through MrGoose's own MCP server or after the contract is changed.

## Piece steps-8: 8. Explore: a live copy of a scenario's world, opened on an Arena page of its own

State in the port: lacks it. Size: large. Needs: nothing; the helper's open, glance and fresh are there

On the Mac: WorldCopy opens the Arena on a page that is none of the owner's tabs, goes to the scenario, presses the page's Explore environment button, waits up to about 95 seconds until the copy's sites are there, and keeps that page open, because the Arena keeps the copy only while its own window for it is open. It knows the states opening (with what is happening now), open, over and failed (with the Arena's own reason, such as a world that cannot be previewed yet or a run still going there), keeps the Arena's words about the copy, notices when the copy has run out, and closes the Arena's window at the end. ExploreModel allows three copies at a time and one for each scenario, makes room by closing one that nobody uses, and ends all of them when the app quits.

Mac files: MAC/Sources/SwanCore/WorldCopy.swift, MAC/Sources/SwanSinger/ExploreModel.swift, MAC/Sources/SwanCore/Resources/arena-page.js, MAC/Sources/SwanCore/Backstage.swift

Seen in the port: Nothing in the Swan layout: electron/swan/arena-page.js has no explore, explored or unexplore, and no file under client/src/app/swan or electron/swan names the button. The standard layout has the same idea for its MCP tools, for one copy at a time: the page operation environment in electron/arena-browser-service.js line 608, envOpen in electron/playwright-arena.js line 795 and openEnvironment in electron/local-control.js line 342.

Building notes: 1. electron/swan/arena-page.js: add worldWindow and worldButton and the actions explore, explored and unexplore from the Mac helper, lines 913-916 and 1484-1511, as they are; the helpers they use are there already (squash line 27, until 225, isSeen 442, textsIn 450, escape 533). 2. New electron/swan/world-copy.cjs after WorldCopy.swift, on the existing PageDriver: a Chrome page of its own (swan.create() in page-driver.cjs line 185, then swan.go to /arena/challenge/{slug}); arrive within 45 seconds, else "The Arena did not load…" or "The Arena went to another page and not to the challenge. It may want you to sign in first, in a tab."; go: up to 12 tries 700 ms apart of the helper's open [scenario, wave or 0], checked with glance; a run going there fails with its sentence; an attempt showing gets the helper's fresh; then explore, and explored every 500 ms up to 190 times: the window gone more than three times, the words "can't be previewed", or hasStopped each end it with the Mac's sentence; the same list of sites seen twice means ready. Site names are the frames' titles without ", live", a second of the same name gets " 2", https only. The Arena's words are kept without any address. Then watch every 15 seconds, 2 after a miss; two misses, a load or a crash of that page mean over. end() asks unexplore and closes the page. 3. New part electron/swan/world.cjs (part name world): the copies by "{slug}|{scenarioId}", at most three; open(spot), close(spot), states() and the event world:state; when three are open, one without a window and unused for two minutes makes room, else the sentence "3 worlds are open already, and the Arena allows no more: … Close one first."; a copy without a window and unused for 30 minutes is closed; whenOff and beforeQuit end all copies and wait for unexplore. 4. electron/swan/swan-bridge.cjs: the list `taken` that OPEN gets (built in open(), from the other Swan tabs) must also hold the world pages, or swan.find(slug, taken) would join a Swan tab to a world's page; world pages do not count among the eight tabs. The part reaches the driver and the hold through bridgeOf(context). 5. The polls go through hold.share, as electron/swan/page-picture.cjs does (lines 106-144), so they run beside the layout's own work; a busy answer is a missed look, never the end of the copy. 6. ipc.cjs one line, preload.js the lines of world, contracts/bridge.ts WorldBridge and WorldSpot { slug, scenario, name, wave }. 7. A test file tests/swan-world.test.cjs with a made-up page, after the copy cases of Tests/SwanCoreTests/WorldTests.swift and Tests/SwanSingerTests/ExploreDeskTests.swift.

New port files: electron/swan/world-copy.cjs, electron/swan/world.cjs, tests/swan-world.test.cjs

Changed port files: electron/swan/arena-page.js, electron/swan/swan-bridge.cjs, electron/swan/page-driver.cjs, electron/swan/ipc.cjs, electron/swan/preload.js, client/src/app/swan/contracts/bridge.ts

Cannot be the same: The Mac opens a hidden web view of its own and keeps it awake in an unseen window (Backstage.swift). The port has one shared Chrome, so the copy's Arena page is a real tab in Chrome's row: the owner can see it and close it, which ends the copy, and while a MrGoose chat holds Chrome the looks rest. Backstage has no counterpart and needs none.

## Piece steps-9: 9. Explore: each site as a real page, read as text with numbered links

State in the port: lacks it. Size: large. Needs: Piece 8.

On the Mac: WorldSite holds one site of the copy in a page of its own and stays on that site's host: no second window, no download, no leaving the world ("That link leaves this world, so it was not opened."). The address the Arena gives holds a token for the copy; it is taken out of every path, text and sentence that leaves the file. world-page.js reads a page as plain text with a number behind each link [L1] and each control [B1], follows or presses one by its number, reads mail shown in frames, and only looks: what posts, sends, saves, deletes or votes gets no number and is named as a button that is left alone. A site that answers 410 or 502 to 504 counts as run out; 401 or 403 gets one more go with the token; one failure gets a second chance and two within a minute end the copy. Each reader (the owner, a reading of everything, the world's fingerprint, an assistant) has pages of their own, so nobody moves a page under anybody else.

Mac files: MAC/Sources/SwanCore/WorldSite.swift, MAC/Sources/SwanCore/Resources/world-page.js, MAC/Sources/SwanCore/WorldCopy.swift, MAC/Tests/SwanCoreTests/WorldTests.swift

Seen in the port: Nothing in the Swan layout. The standard layout's electron/environment-service.js does a simpler version for the MCP tools: a hidden BrowserWindow for each site (partition mrgoose-environment, sandboxed, origin kept on will-navigate and will-redirect, window.open denied, downloads and permissions refused, settle(), one action at a time for each site) and environmentPage, which gives the page's flat innerText in parts of 6,000 characters with up to 150 links and 60 buttons and a shorter list of words it refuses; it hides a token only in the query values of paths.

Building notes: 1. New electron/swan/world-page.js: the Mac's Sources/SwanCore/Resources/world-page.js as it is (191 lines of plain page script; SwanWorld.call('read' | 'press', value) answers JSON text). 2. New electron/swan/world-site.cjs after WorldSite.swift, with pages made the way EnvironmentService makes them but one partition for each copy without "persist:", so what the sites store goes with the copy: put the helper in with webContents.executeJavaScriptInIsolatedWorld after each dom-ready of the main frame. read(path?, withNumbers = true): go when a path is given, then ask read every 350 ms for up to 12 seconds until it is not loading and text and address were the same twice; each link's address is kept by its shown path (known) and never given out. press(ref): letters and digits of the ref in capitals; a problem is thrown; an address that comes back is gone to, else settle; then read. settle: not loading and the same address four times 100 ms apart, 30 seconds at most. One thing at a time for each page. Token: the secrets are the non-empty query values of the first address; shown(url) leaves out items whose name fits the Mac's pattern `telling` (WorldSite.swift line 81) or whose value is a secret of 6 or more characters, and keeps a fragment that begins with / or !; clean(text) replaces secret values and token-like query values with "…"; titles, labels, texts, paths and error sentences all pass it. Staying home: will-navigate and will-redirect to another host are stopped with the note; frames inside a page may go home or to about, data and blob; a new window opens in place when it is the same host; a download is cancelled with "That is a file to download and not a page, so it was not opened."; permissions are refused. Status of the main frame from did-navigate's response code or session.webRequest.onHeadersReceived: 410, 502, 503, 504, or 400 and above at the first address, mean over; 401 and 403 get one retry with the secrets added, then "{name} does not let a visitor open {path}."; a load that fails means over, except without internet. A page's own questions are shown only in the owner's window and answered no for every other reader. 3. In world-copy.cjs: site(name, reader), find(name) by name or its beginning, leave(name, reader), hush(), and the rule of one more go. 4. Leave electron/environment-service.js as it is; the MCP tools use it. 5. tests/swan-world-site.test.cjs after the site and page cases of Tests/SwanCoreTests/WorldTests.swift.

New port files: electron/swan/world-page.js, electron/swan/world-site.cjs, tests/swan-world-site.test.cjs

Changed port files: electron/swan/world-copy.cjs

Cannot be the same: The sites open in Electron's own pages, as MrGoose's environment service already does, not in the shared Chrome; only the Arena page that keeps the copy alive is in Chrome. The Mac's separate script world becomes Electron's isolated world.

## Piece steps-10: 10. Explore: the window, and the Explore buttons on the Arena brief and the Dossier

State in the port: lacks it. Size: large. Needs: Pieces 8 and 9. Piece 11 for what the two keep buttons do.

On the Mac: Explore, beside the brief on the Arena screen and on each Dossier page (a menu when the world has several scenarios), opens a window "World of {code}" or brings it forward; while a copy lives the button reads Show World. The window shows the sites side by side as a row to pick from, each a real page to click in, with Back, Reload and First Page, the path without the token, Read Everything with how far it is and Stop, and Save What I See. Below the page are the newest message and the Arena's own words about the copy. While the copy is being made it says what is happening with a running clock; when there is none, or it has run out, it says why and offers Try Again or Open a New Copy. Closing the window ends the copy. Up to three windows.

Mac files: MAC/Sources/SwanSinger/ExploreView.swift, MAC/Sources/SwanSinger/ExploreModel.swift, MAC/Sources/SwanSinger/ArenaBrief.swift, MAC/Sources/SwanSinger/DossierPage.swift

Seen in the port: Only Compare is a window of its own: shell/registered.ts WINDOW_LOADERS has compare alone, contracts/routes.ts WindowLoaders (line 45) likewise, client/src/main.ts line 14 knows window.mrgooseSwanCompare, shell/start.ts line 13 takes 'layout' or 'compare', and electron/swan/compare-window.cjs is the one window part. arena/arena-brief.component.ts has To Chat and Copy in its first card, and dossier/world-page.component.ts has Ask My Model, Send, Copy and More in its header; neither has Explore.

Building notes: 1. New electron/swan/world-window.cjs after the pattern of compare-window.cjs: one BrowserWindow for each copy, 1040 x 760, at least 560 x 400, titled "World of {code}", the next one 28 pixels lower and to the right, a session of its own, a preload of its own, the app's address, no navigation. Under the toolbar a WebContentsView (Electron 45.2.1) with the owner's page of the picked site, laid out from the toolbar's measured height. Closing the window ends its copy. Its own channels swan-explore:*, answered for that window's main frame only: take, pickSite, back, reload, home, readAll, stopReading, saveSeen, renew, and the events state, site, reading and said. 2. New electron/swan/world-preload.js: window.mrgooseSwanExplore. 3. New client/src/app/swan/explore/explore-root.component.ts, the window's root with the class swan-root, kit/swan.css and one swan-dialog-host, as contracts section 9 point 8g asks of Compare, and explore/explore-window.store.ts. States and words after ExploreView.swift: "No copy was opened" with Try Again; the opening step with the time since it began; when open, the sites as kit/segments when there are several, Back (Ctrl+[), Reload (Ctrl+R), First Page, the path, a spinner, "Reading {site}, {n} pages so far" with Stop or "Read Everything", and "Save What I See"; "This copy has run out" with "Open a New Copy"; "There is no copy to look at" with the reason and Try Again; "{name} cannot be reached" with Try Again. 4. New explore/explore.store.ts for the main window (SwanExplore: isLive(spot), show(spot), renew(spot)), explore/explore-button.component.ts ("Explore" or "Show World") and explore/explore-menu.component.ts (one scenario is a button, several a menu "Explore"). 5. shell/registered.ts and contracts/routes.ts: WINDOW_LOADERS.explore; client/src/main.ts: the window with mrgooseSwanExplore starts startSwan('explore'); shell/start.ts takes it. 6. arena/arena-brief.component.ts: the button among the first card's buttons when the scenario belongs to the tab's challenge. dossier/world-page.component.ts: the menu in the pane header. The Mac hides it for a world without markers (World.isPlain, from the later markers work); until the port has that, show it always. 7. contracts/bridge.ts (ExploreWindowApi and world.show), contracts/services.ts, desk/tokens.ts and shell/swan.providers.ts (SWAN_EXPLORE), kit/emoji.ts (explore, Emoji.swift line 51), and the rows for the new window in docs/swan-layout-contracts.md sections 3 and 8.

New port files: electron/swan/world-window.cjs, electron/swan/world-preload.js, client/src/app/swan/explore/explore-root.component.ts, client/src/app/swan/explore/explore-window.store.ts, client/src/app/swan/explore/explore.store.ts, client/src/app/swan/explore/explore-button.component.ts, client/src/app/swan/explore/explore-menu.component.ts

Changed port files: client/src/app/swan/shell/registered.ts, client/src/app/swan/shell/start.ts, client/src/app/swan/shell/swan.providers.ts, client/src/main.ts, client/src/app/swan/contracts/routes.ts, client/src/app/swan/contracts/bridge.ts, client/src/app/swan/contracts/services.ts, client/src/app/swan/desk/tokens.ts, client/src/app/swan/arena/arena-brief.component.ts, client/src/app/swan/dossier/world-page.component.ts, client/src/app/swan/kit/emoji.ts, electron/swan/world.cjs, electron/swan/preload.js, docs/swan-layout-contracts.md

Cannot be the same: The owner clicks straight into the site's page in an Electron view. The picture of the page and the guard around Send are for the Arena page only and have no part here.

## Piece steps-11: 11. Keeping what was found: Save What I See, Read Everything, and Found in its world on the Dossier

State in the port: lacks it. Size: large. Needs: Pieces 8 and 9; piece 10 for the two buttons in the window.

On the Mac: Save What I See puts the text of the page in view into explored.json as a dated note by "You". Read Everything goes through every site along its links and the places in its side bars, up to 40 pages each and each page once, and keeps the text to search in; a reading that is stopped or cut short replaces only the pages it read and takes away nothing kept before. The file is apart from the Dossier's own, so the owner's notes are never touched. Scenarios share what was found only when their worlds hold the same things: the same sites, and at least seven in ten of the words and links of each first page. Each Dossier page shows a card Found in its world with the notes (copy, delete after asking) and the text of the pages with a search, Copy All and delete.

Mac files: MAC/Sources/SwanCore/Explored.swift, MAC/Sources/SwanCore/WorldWalk.swift, MAC/Sources/SwanSinger/ExploreModel.swift, MAC/Sources/SwanSinger/ExploreView.swift, MAC/Tests/SwanSingerTests/ExploreDeskTests.swift

Seen in the port: electron/swan/documents.cjs line 16 and SwanDocuments in contracts/documents.ts have six names and no explored; dossier/world-page.component.ts shows the summary, the names, the world and the scenes, nothing found. The standard layout keeps notes of its own for the MCP tools in another place: backend/Services/WorldNotes.cs (on the challenge's row, with a fingerprint), the operations environment_match and environment_save in backend/ControlEndpoints.cs lines 97 and 109, and worldFingerprint in electron/playwright-arena.js line 831. That fingerprint is the same idea as the Mac's WorldMark with other rules.

Building notes: 1. New core/explored.ts after Explored.swift: the types ExploredNote { id, date, by, site, path, text }, ExploredPage { site, path, title, text } and Explored { id, spots, sites, mark, notes, pages, read? }; plain functions worldsOf(list, slug, scenarios) (newest first), place, keepNote, keepPages(pages, isWhole) (a whole reading replaces by site, a partial one only the same site and path), removeNote, removePages, forget, only (what forgetting would delete for good), tidy, wholeText, find(words, most = 60) (lines with all the words first, then pages that have them on different lines; capitals and accents do not count); worldMark(pages) (s|site, w|site|word for the title's words and the first 600 words of four letters or more, l|site|path without its query, digits as #, 60 characters) and alike (the same sites, at least 12 marks, at least 0.7 of the union for each site). 2. New electron/swan/world-walk.cjs after WorldWalk.swift: ways to go (a path, or a control to press on a path), each once; the same place with other queries at most four times; a control counts when it is a place (isPlace); six misses in a row end it; it answers { pages, isWhole } and tells the count after each page. In electron/swan/world.cjs: readAll(names) site after site with the reader walk, stopReading, mark() with the reader mark (empty when any site could not be read), saveSeen, and the closing sentence after ExploreModel.outcome ("Read {n} pages of … Their text is in the Dossier, where you can search it." and "It ended before everything was read, and took away nothing that was kept before."). 3. The file: make explored the seventh document (electron/swan/documents.cjs NAMES, contracts/documents.ts, docs/swan-layout-contracts.md section 6 point 1), owned by a new explore/explored.store.ts that follows section 6 (read once, setAside for a wrong shape, save through SwanDesk.onSave); the main process hands found notes and pages to the main window in an event and the store keeps them. The pages can come to megabytes and the file is written whole each time, as on the Mac. 4. New explore/found-cards.component.ts after FoundCards in ExploreView.swift: the line "{codes}: {sites}. Their worlds hold the same things.", each note folded under "{date}, {by}, {site} {path}" with Copy and Delete ("Delete what was found on {date}?"), and "The text of {n} pages, read {date}" folded with "Search in them" (150 ms after the last key), Copy All, Delete ("Delete the text of these pages?"), the hits as a line with its site and path, or else the pages folded. 5. dossier/world-page.component.ts places the cards; dossier/dossier.store.ts forget also forgets the world's found things (see piece 14). 6. core/explored.spec.ts after the keeping, likeness and search cases of Tests/SwanCoreTests/WorldTests.swift.

New port files: client/src/app/swan/core/explored.ts, client/src/app/swan/core/explored.spec.ts, client/src/app/swan/explore/explored.store.ts, client/src/app/swan/explore/found-cards.component.ts, electron/swan/world-walk.cjs

Changed port files: electron/swan/documents.cjs, electron/swan/world.cjs, client/src/app/swan/contracts/documents.ts, client/src/app/swan/dossier/world-page.component.ts, client/src/app/swan/dossier/dossier.store.ts, docs/swan-layout-contracts.md

Cannot be the same: 

## Piece steps-12: 12. World tools for assistants (world_open, world_read, world_click, world_save)

State in the port: has part of it. Size: medium. Needs: Pieces 8, 9 and 11, and the decision of the assistants' tools area.

On the Mac: On the Mac an assistant can open a world, read a page of a site as text in parts of 8,000 characters with numbered links and where they go, click by number, read every page of a site (all), and save a summary into the Dossier for every scenario whose world holds the same things; the Dossier tool gives it back and searches the pages that were read. It reads in pages of its own and never moves the owner's.

Mac files: MAC/Sources/SwanSinger/AssistantWorld.swift, MAC/Sources/SwanCore/AssistantToolsWorld.swift

Seen in the port: MrGoose's own MCP server has env_open, env_read, env_click and env_save (mcp/catalog.cjs lines 58-61, mcp/README.md lines 34-39; electron/local-control.js lines 342-401 and 583-643; electron/environment-service.js; electron/playwright-arena.js lines 795-887). Against the Mac: one copy at a time and not three, flat text in parts of 6,000 without the numbers in the text, no reading of everything, no search, a shorter list of what is refused, and the notes go to the challenge's sheet in the backend (backend/Services/WorldNotes.cs) and not to the Swan Dossier.

Building notes: This waits for the assistants' tools area. The cheapest way is to leave env_* as they are. To bring them level: point the four operations in electron/local-control.js at the world part of pieces 8, 9 and 11 with the reader assistant, answer after said() and readAll() in Sources/SwanSinger/AssistantWorld.swift (8,000 characters up to a line's end, "Where the links go", "This is a part. The next one begins at offset …", the reading's outcome given once), add all to env_read, and let env_save also keep an Explored note by "An assistant". That changes what MrGoose's MCP tools do in the standard layout too, and it crosses contracts section 4 point 9.

New port files: 

Changed port files: electron/local-control.js, mcp/catalog.cjs, mcp/README.md

Cannot be the same: MrGoose's tools work on the challenge folder that is open in MrGoose and keep notes with that folder; the Mac's work on any open challenge and keep them with the Dossier. Unless the two stores are joined, an assistant's notes and the owner's found things stay in two places on the PC.

## Piece steps-13: 13. Library: the tools a model called, beside its note

State in the port: lacks it. Size: small. Needs: Pieces 1 and 2; piece 5 for attempts from saved results.

On the Mac: Beside a note on a model in the Library a line says "Tools it called, in the {n} of them whose steps are known: {tool} {count}, …" for that model's attempts, and Add to Note writes it under What it called. When none has known steps it says "Open an attempt to have its tools counted here."

Mac files: MAC/Sources/SwanSinger/StepsView.swift, MAC/Sources/SwanSinger/LibraryEditors.swift, MAC/Sources/SwanCore/StepStore.swift

Seen in the port: client/src/app/swan/library/model-note-editor.component.ts has the field "What it called" (line 40) and a line counting the owner's attempts by outcome (tally, lines 59-67, over the attempts of that model, challenge and scenario), but nothing about tools.

Building notes: New steps/tool-tally.component.ts after ToolTally in StepsView.swift: the input is the same list of attempts the editor's tally already works out; 300 ms after the last change it asks the steps part for tools({ ids }) from the kept files (piece 2) and, for attempts of saved results, GET /results/{competition}/tools (piece 5), a kept file first; it joins and sorts them the most used first with countedTools. The button "Add to Note" gives the words to the editor, which appends them to `called` on a new line. Place it in library/model-note-editor.component.ts above "What it filters" when the note names a model.

New port files: client/src/app/swan/steps/tool-tally.component.ts

Changed port files: client/src/app/swan/library/model-note-editor.component.ts

Cannot be the same: 

## Piece steps-14: 14. Forget This World asks first

State in the port: lacks it. Size: small. Needs: nothing for the question itself; piece 11 for the counts of what was found

On the Mac: Since 35d90ad the Mac asks before a world is forgotten and says what goes for good: the owner's own notes about it, the summary the model wrote, and, once worlds can be explored, the notes found in it and the text of the pages read there. When nothing of the owner's is in it, it says that it comes back when its challenge is opened again.

Mac files: MAC/Sources/SwanSinger/DossierPage.swift, MAC/Sources/SwanSinger/ExploreModel.swift

Seen in the port: client/src/app/swan/dossier/world-page.component.ts line 35: the More menu's only entry calls store.forget(world().id) at once, and DossierStore.forget (dossier/dossier.store.ts line 83) removes the world and saves without asking, so the owner's notes on that world go with one click.

Building notes: In dossier/world-page.component.ts, ask through SWAN_DIALOGS before store.forget, with the sentence of ExploreModel.farewell (ExploreModel.swift lines 155-161): "This also deletes {your own notes about it, the summary your model wrote, n notes found in its world and the text of n pages read there}. The briefs come back when the challenge is opened again, but these do not." or "Nothing of yours is in it. It comes back when its challenge is opened again." The first two items can be built now from world.notes and world.summary; the two counts come from only() of core/explored.ts once piece 11 is there, and then forgetting also calls the explored store's forget.

New port files: 

Changed port files: client/src/app/swan/dossier/world-page.component.ts, client/src/app/swan/dossier/dossier.store.ts

Cannot be the same: 

## Shared files

electron/swan/arena-page.js
electron/swan/page-calls.cjs
electron/swan/ipc.cjs
electron/swan/preload.js
electron/swan/swan-bridge.cjs
electron/swan/page-driver.cjs
electron/swan/documents.cjs
electron/local-control.js
mcp/catalog.cjs
backend/SwanEndpoints.cs
backend/Services/Swan/ArenaResults.cs
client/src/main.ts
client/src/app/swan/contracts/bridge.ts
client/src/app/swan/contracts/arena-calls.ts
client/src/app/swan/contracts/arena-types.ts
client/src/app/swan/contracts/services.ts
client/src/app/swan/contracts/documents.ts
client/src/app/swan/contracts/backend.ts
client/src/app/swan/contracts/routes.ts
client/src/app/swan/contracts/index.ts
client/src/app/swan/desk/tokens.ts
client/src/app/swan/shell/registered.ts
client/src/app/swan/shell/swan.providers.ts
client/src/app/swan/shell/start.ts
client/src/app/swan/kit/emoji.ts
client/src/app/swan/core/attempt-detail.ts
client/src/app/swan/past/past-rules.ts
client/src/app/swan/results/run-detail.component.ts
client/src/app/swan/arena/arena-brief.component.ts
client/src/app/swan/arena/arena-tabs.store.ts
client/src/app/swan/dossier/world-page.component.ts
client/src/app/swan/dossier/dossier.store.ts
client/src/app/swan/library/model-note-editor.component.ts
client/src/app/swan/compare/comparison.ts
client/src/app/swan/compare/evidence.ts
client/src/app/swan/compare/compare.store.ts
docs/swan-layout-contracts.md
CHANGELOG.md

## Open questions of the mapper

- Do assistants get Swan tools on the PC at all? docs/swan-layout-contracts.md section 4 point 9 says no call of the layout is offered to an agent. Pieces 7 and 12 depend on that answer, which belongs to the assistants' tools area.
- Does a tab behind others in the shared Chrome keep the Arena's copy of a world alive, and for how long? The Mac needed a special unseen window for it. MrGoose's own env_open suggests that it works (mcp/README.md: the copy lasts as long as its Arena tab and dialog stay open), but only a real run can tell; it belongs in section 13 of the contracts.
- Where should explored.json live: as a seventh document owned by a client store (what contracts section 6 expects, and what piece 11 proposes), or owned by the main process, which does the reading? With several megabytes of page text the whole file is written at each change either way.
- The steps page call has to take Chrome's turn. Should the line under an attempt try again by itself after a busy answer, or only on the button? The contract says a busy call is not tried again by itself (section 4 point 3).
- Attempts kept before this change have no chat id, so their steps can only be found after the attempts are read again from the Arena (Get Result, Read 50 More). worthKeeping in past/past-rules.ts has to let such a fresh copy replace the kept one; I did not read that function.
- The markers work of another area reads values out of kept steps on the Mac (MarkerValues.swift uses StepStore.stamps, and StepsModel calls workbench.stepsArrived). Piece 2 leaves a hook, onKept, and an optional stamps call for it; whoever builds markers should say what they need.
- The sealed-challenge rules of 31 December (kinds and lengths in place of text) touch this area only in the assistants' tools, AssistantSteps.swift and AssistantWorld.swift. They matter for pieces 7 and 12 only.
- The Mac hides the Dossier's Explore menu for a world without markers (World.isPlain, from the later markers work). The port has no such field yet; piece 10 shows the menu always until it does.
- I did not run or build anything, and read no stored attempts or sent texts. Test files in the port are ignored by git and lie only in the worktree (tests/ and *.spec.ts), so new specs stay on disk as the contracts say.