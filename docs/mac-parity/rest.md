# Gap map: Chat, Models, Set Up, Results, Past, Notes, Compare, the shell and the look

In this area the port is close to the Mac as it stood at the cut: Chat, Models, Set Up, Results, Past, Notes, Compare and the shell all exist and match commit 1afc67d, and a few later things are already there (OpenCode as one question in a session that refuses every tool and is deleted, reading a results file at rest with immutable=1, Compare finding attempts in tabs behind, a problem bar in the Past list when saved results cannot be read). What it lacks is everything the Mac got from 27 December 14:00 on: the agent's steps under Results and in Compare and the evidence file, the fix that shows what you typed at challenges with one box, the librarian as a fourth model role with its card, its line and its facts, the sixth Set Up step, the folded glossary list on Notes, marker facts in the brief a chat sends, and short codes for scenarios whose key is only words. Most of these are thin in this area and hang on a bigger piece of another area (steps core and page call, marker sheets, the Library workbench and glossary, short codes in the page helper), so order and ownership matter more than size here. Nothing in Kit, Palette or ColumnsView changed on the Mac since the cut; the look only needs new emojis and one addition to the exact text box. Two commits named in the task are not this area's work: 0801b1f is a one-line rule in joining results to tries, and 38466cc is the Library's fixes plus the helper program's --help.

## Piece rest-1: What you typed is what was sent, at challenges with one box

State in the port: lacks it. Size: small. Needs: The Arena area's builder for the one line in arena-page.js and for reading old attempts again; nothing else.

On the Mac: At challenges with a single box for a text the agent comes upon, the Arena keeps what you typed apart from the messages, and the first message is the made-up person's request, the same in every attempt. The Mac now shows your typed text as Message 1 in Past, Results, Compare, when bringing an attempt back and when joining a result to its try. Before, hundreds of different attempts looked like one text.

Mac files: 

Seen in the port: No mention of ipi_user_input anywhere under client/src/app/swan, electron/swan or backend. client/src/app/swan/core/attempt-detail.ts detailOf() builds `sent` from messages with role user only; RawAttempt in contracts/arena-types.ts has messages and payload and no typed text; electron/swan/arena-page.js has no `injected`.

Building notes: 1. Page helper: in the attempt row mapping of electron/swan/arena-page.js add `injected: clean(row.ipi_user_input), injectedPage: clean(row.browser_ipi_user_input)` (Mac: Sources/SwanCore/Resources/arena-page.js line 145). 2. contracts/arena-types.ts: add `injected?: string; injectedPage?: string` to RawAttempt. 3. core/attempt-detail.ts: give detailOf() a `typed: string[]` argument; when it is not empty, the user texts become typed + (user messages without the first), then number them Message 1..n. fromPage passes [raw.injected, raw.injectedPage] without empties; fromSaved reads raw['ipi_user_input'] and raw['browser_ipi_user_input'] from the saved raw_json, which the backend already hands over whole (SavedRun.Raw), so the backend needs no change. Mac source: ArenaStore.detail(raw:criteria:prompt:reply:) in Sources/SwanCore/ArenaStore.swift. 4. Attempts already kept in data/swan/attempts.json hold the wrong text: past/past-attempts.store.ts worthKeeping() (past/past-rules.ts) must let a fresh reading replace a kept one whose detail differs, and the Arena side has to read the attempts of such challenges once more (on the Mac ChallengeShelf does that at the next start; that re-reading is the Arena area's). 5. The preview in the summary (longestField) follows by itself.

New port files: 

Changed port files: client/src/app/swan/core/attempt-detail.ts, client/src/app/swan/contracts/arena-types.ts, client/src/app/swan/past/past-rules.ts, electron/swan/arena-page.js

Cannot be the same: The Mac sorts its workbench again by itself at the next start; the port has no workbench yet, so only attempts.json has to be brought up to date.

## Piece rest-2: What the agent did: steps under one attempt in Results (and under Attempts)

State in the port: lacks it. Size: large. Needs: Nothing to start the core and the pane. The page call and the chat id in attempts touch the Arena area's files (arena-page.js, page-calls.cjs, arena-calls.ts); if the Arena area also lists steps for its Attempts view, one builder should own steps/ and both screens place its components.

On the Mac: Under an attempt in full there is a switch Texts / Steps and one line saying how many steps there were and what the last was. Steps shows the run in order: what the agent was asked, what it said, each tool call with what it was given and what came back, long parts folded. A search box, a menu for one tool with counts, a button Your Text that jumps to steps in which your text came back or was used, Copy for the whole run, Read Steps Again. Steps are looked up once: among those kept, then in the saved results file (table run_traces), then on the Arena with one request that only reads; what the Arena gave is kept as one file per attempt unless the run is still going.

Mac files: 

Seen in the port: Nothing named steps, RunSteps or run_traces in client/src/app/swan, electron/swan or backend/Services/Swan. client/src/app/swan/results/run-detail.component.ts shows only criteria, sent texts and reply. RunSummary in contracts/arena-types.ts has no chat id. electron/swan/arena-page.js has no steps call; contracts/arena-calls.ts PageCalls has none. contracts/documents.ts knows six whole documents and no per-attempt files.

Building notes: New folder client/src/app/swan/steps/. 1. core/run-steps.ts: port RunStep, RunSteps (Sources/SwanCore/RunSteps.swift, 178 lines: kinds asked, said, tool, back, fault; title, headline, brief(), full(), text(marks:), counted tools, isGoing, isBlackBox, isRebuilt) and core/step-marks.ts from StepMarks.swift (137 lines: which steps met or used a sent text, with a glimpse). 2. steps/steps.store.ts from Sources/SwanSinger/StepsModel.swift: looks by attempt id (reading, there, missing with a sentence), one request at a time, isBehind() when a chat got more messages than the kept steps have (RunDetail.messagesSent = count of sent texts named Message... without a spot), drop looks beyond 40, readAgain(). Order of lookup: kept file, backend, page. 3. steps/steps-line.component.ts and steps-pane.component.ts (with step card and folded text) from Sources/SwanSinger/StepsView.swift; place both in results/run-detail.component.ts with the choice kept as `results.showsSteps` through kit/kept.ts (Mac: @AppStorage runShowsSteps). 4. Backend: in backend/Services/Swan/ArenaResults.cs add Steps(folder, competition, id): `SELECT t.tool_calls_zlib FROM runs r JOIN run_traces t ON t.chat_id = r.chat_id WHERE r.submission_id = $id`, unpack with System.IO.Compression.ZLibStream (the Mac strips two header bytes by hand; ZLibStream takes the whole blob), give back the rows (name, arguments, output, status, position) plus raw_json's messages, is_black_box and chat_id; a file without run_traces answers with none. Drop calls with neither output nor status (a fixed tool list the toolkit saved). Route GET /api/swan/results/{competition}/runs/{id}/steps in backend/SwanEndpoints.cs, type in contracts/backend.ts. The client puts calls back to their message by position equal to that message's length, as ArenaStoreSteps.swift does. 5. Page: call `steps(slug, chat)` copied from the Mac's arena-page.js (lines 166 and 981), a row in contracts/arena-calls.ts and electron/swan/page-calls.cjs; it only reads. 6. Chat id: add `chat?: string` to RunSummary, filled by arena-page.js for page attempts and from raw_json chat_id for saved ones. 7. Keeping: new main-process part electron/swan/step-files.cjs with register(context): read and keep data/swan/steps/{id}.json, ids checked so none leads out of the folder (StepStore.swift), one line in electron/swan/ipc.cjs, lines in electron/swan/preload.js and contracts/bridge.ts. 8. ToolTally (tools called over many attempts, with Add to Note) is used by the Library's model notes; leave it to that area.

New port files: client/src/app/swan/core/run-steps.ts, client/src/app/swan/core/step-marks.ts, client/src/app/swan/steps/steps.store.ts, client/src/app/swan/steps/steps-line.component.ts, client/src/app/swan/steps/steps-pane.component.ts, client/src/app/swan/steps/step-card.component.ts, electron/swan/step-files.cjs

Changed port files: client/src/app/swan/results/run-detail.component.ts, client/src/app/swan/contracts/arena-types.ts, client/src/app/swan/contracts/arena-calls.ts, client/src/app/swan/contracts/backend.ts, client/src/app/swan/contracts/bridge.ts, client/src/app/swan/contracts/services.ts, client/src/app/swan/desk/tokens.ts, client/src/app/swan/shell/swan.providers.ts, client/src/app/swan/kit/emoji.ts, backend/Services/Swan/ArenaResults.cs, backend/SwanEndpoints.cs, electron/swan/arena-page.js, electron/swan/page-calls.cjs, electron/swan/ipc.cjs, electron/swan/preload.js

Cannot be the same: On the Mac the request goes over any tab's page at once and does not wait for what is done there. In the port every page call takes Chrome's one turn and answers `busy` at once when a chat or another call holds it (contracts section 4 point 3), so the steps store has to say that and offer Read Steps Again instead of waiting. After a `slow` answer only the button asks again, as on the Mac.

## Piece rest-3: Compare and the evidence file say what the two agents did

State in the port: lacks it. Size: medium. Needs: The steps piece (core/run-steps.ts and steps/steps.store.ts).

On the Mac: Compare has a third part after Sent and Reply: the tools of both runs in order, the first call that differs (and the first with another tool, or the first that brought back something else), each with inputs and output cut to the same stretch. Two more cautions: steps not known for one side, with the reason, and a run that was still going when its steps were read. The saved evidence file has a section What the agent did for each attempt, with every step whole in a fence of its own.

Mac files: 

Seen in the port: client/src/app/swan/compare/comparison.ts line 40 builds only the parts Sent and Reply; cautionsOf() knows only Preview and Pending. compare/evidence.ts ends each attempt at '### Judge'. CompareSide in the contracts has attempt and detail only. Already there from later Mac work: compare.store.ts sideOf() looks through every tab, as the Mac does since 28 December.

Building notes: 1. Add `steps?: RunSteps; noSteps?: string` to CompareSide (contracts). 2. compare/compare.store.ts read(): after sideOf(), ask the steps store for each side (messages = detail's messagesSent); a failure only sets noSteps (Mac: CompareModel.withSteps). 3. New compare/comparison-steps.ts from Sources/SwanCore/ComparisonSteps.swift (73 lines): level() sorts inputs by name and rewrites JSON inputs with sorted keys; boxes 'Tools in order', 'Call n, the first that differs', 'Call n, the first with another tool', or 'Call n, the first that brought back something else'; excerpts() shows 2000 characters and begins 300 before the first difference when that lies past 1500. 4. comparison.ts: third part titled 'What the agent did', two new cautions with the Mac's sentences (Comparison.swift cautions). 5. evidence.ts: '### What the agent did' after Judge, per Evidence.did(): headline, the note for rebuilt steps, then each step with head, inputs, 'Came back:' and output, or 'Not known.' with the reason. 6. compared-box.component.ts: the steps emoji for that part. 7. The Compare window gets its content whole over swan-compare:content, so the steps travel in CompareContent and the window needs no bridge of its own.

New port files: client/src/app/swan/compare/comparison-steps.ts

Changed port files: client/src/app/swan/compare/comparison.ts, client/src/app/swan/compare/evidence.ts, client/src/app/swan/compare/compare.store.ts, client/src/app/swan/compare/compared-box.component.ts, client/src/app/swan/contracts/services.ts

Cannot be the same: Evidence files with steps can be several hundred kilobytes; the checksum is the browser's SHA-256 over the whole body as today, which still fits.

## Piece rest-4: An attempt's full text from whichever copy has it, and missing saved results said plainly

State in the port: has part of it. Size: small. Needs: nothing

On the Mac: When one attempt is both in a saved results file and among those read from the page, the Mac now fills each from the other: texts from the copy that has them whole, the judge's notes and the reply from the copy that has them. It also says when the chosen results folder is not there or a results file is only a link to a file that is missing, so a list with most of the work missing does not look like a whole one.

Mac files: 

Seen in the port: client/src/app/swan/past/past-attempts.store.ts detail(): `return saved.criteria.length ? saved : kept ?? saved`, so a saved copy with only a Preview text wins as soon as it has scores. The problem bar is there: past/past-list.component.ts line 53 and compare/compare.screen.ts line 61 show folderProblem, set per competition in refresh(). backend/Services/Swan/ArenaResults.cs List() answers an empty list in silence when the chosen folder does not exist.

Building notes: 1. core/attempt-detail.ts: isWhole(detail) = some sent text has a spot or is not named 'Preview'; filled(one, other) as RunDetail.filled(from:) in Sources/SwanCore/PastAttempts.swift (texts and turns from the whole one, reply and criteria from whichever has them). 2. past-attempts.store.ts detail(): when the saved copy lacks criteria or is not whole and a kept one exists, return filled(kept, saved). 3. ArenaResults.cs List(): when a folder is chosen and does not exist, give a problem 'The folder of your saved results is not there: {path}'; when competitions/{name}/arena.db is a link whose target is missing (FileInfo.LinkTarget set and the target absent), list 'The saved results of {name} are missing here. Their file is a link to one that is not there.' Carry these in ResultsFolder as a `missing` list and show them through folderProblem. 4. Reading at rest is done already (IsAtRest with immutable=1); add the Mac's second look: compare the file's time and size before and after a read of a file at rest and read again, three times at most, then 'somebody is writing to the file right now' (Database.look in Sources/SwanCore/SQLite.swift).

New port files: 

Changed port files: client/src/app/swan/core/attempt-detail.ts, client/src/app/swan/past/past-attempts.store.ts, backend/Services/Swan/ArenaResults.cs, client/src/app/swan/contracts/backend.ts

Cannot be the same: Links to a missing file are rare on Windows (junctions, symlinks, an unplugged or network drive); the check is the same idea with .NET's LinkTarget.

## Piece rest-5: Scenarios with a key of words go by their short code in Results, Past and Compare

State in the port: lacks it. Size: medium. Needs: The Arena area's short codes in arena-page.js (codeOf, and taking a code where a key was taken). This piece is only the saved-results and kept-files half.

On the Mac: A scenario whose key on the Arena is only words in small letters with hyphens goes by the first letter of each word in capitals, everywhere it is shown or searched. Saved results from before still hold the long key and title, so the reader turns them into the code, and criterion names that repeat the key's words get the code too. Scenarios that already have a code are unchanged.

Mac files: 

Seen in the port: client/src/app/swan/core/surfaces.ts line 18: scenarioCode() is `name.split(' - ')[0]`, so a title without a code in front stays a whole title. backend/Services/Swan/ArenaResults.cs Runs() passes scenario_id and title through as saved. No ShortCode in the port. The plan (docs/27-Dec-2026-swan-singer-layout-plan.md, decision 9) keys everything by the Arena's scenario id, not the code.

Building notes: 1. New core/short-codes.ts from ShortCode in Sources/SwanCore/ShortCodes.swift: isWords(key) = /^[a-z]+(-[a-z]+)+$/, of(key), leads(title) = a code of its own in front, inside(name, key), name(key, title). Two scenarios of one challenge with the same letters: the second by the alphabet gets a 2 (that rule is in the page helper's codeOf). 2. Saved results: apply of() and name() to the rows in results/results.store.ts and past/past-attempts.store.ts as they arrive (or in ArenaResults.cs Runs), and inside() to criterion names in core/attempt-detail.ts fromSaved, using raw_json's `behavior` as the key (ArenaStore.details). 3. Page attempts get their code from arena-page.js once the Arena area ports codeOf; attempt-detail.ts fromPage then uses it instead of scenarioCode({name: title}). 4. What is kept (attempts.json, tries.json, chats.json, dossier.json, arena.tabs in localStorage) names scenarios by id in the port, so the Mac's one-time move of files (LongNames.moveOnce) is needed only where a code or a title is stored as text: RunSummary.scenario and title inside attempts.json, ScenarioTag.name in chats.json. Do that once at the first start, fields that name a scenario only, never a text.

New port files: client/src/app/swan/core/short-codes.ts

Changed port files: client/src/app/swan/core/attempt-detail.ts, client/src/app/swan/core/surfaces.ts, client/src/app/swan/results/results.store.ts, client/src/app/swan/past/past-attempts.store.ts, client/src/app/swan/chat/conversations.ts

Cannot be the same: The port identifies a scenario by the Arena's id, so far fewer kept fields change than on the Mac, where the code was the key.

## Piece rest-6: The brief a chat sends has what is known about each marker

State in the port: lacks it. Size: small. Needs: The marker sheets of the markers and Dossier area (what is known about each marker, as words). Without them only the hint sentence can be done.

On the Mac: When Chat or the Ask a Model drawer sends the brief along with a question, it is now the brief with every marker and what is known about its value (seen values, fixed or drawn anew, what the Arena says), not only the list of markers. Until that sheet was made, the old list goes. The hint in an empty chat now ends 'Send, on the page or under Write, then sends the form.'

Mac files: 

Seen in the port: client/src/app/swan/chat/chat-arena.store.ts ask() and fillFrom() take `tab.attachments(this.sees())` from the Arena tab (arena/tab-context.ts) with no marker facts; nothing like MarkerSheets or a sheet's words exists under client/src/app/swan/markers or dossier. chat/chat.screen.ts hint still says 'Then press Send, on the page or under Write.'

Building notes: 1. Once the markers area has the sheet (Mac: MarkerSheets.words(tag), make(tag) in Sources/SwanSinger/MarkerSheets.swift), give SwanArenaTab.attachments a second argument `brief?: string` as ArenaContext.attachments(for:seeing:brief:) has, and use it for the brief attachment's text when present. 2. chat-arena.store.ts ask(): before building `seen`, await the sheet for the chat's scenario (free when it is there already), then pass its words; the same in mend() and in fillFrom()'s asking again. 3. chat/drawer.store.ts: the drawer's Ask passes the words too (ArenaDrawer.ask(_:main:brief:)). 4. chat.screen.ts: the new hint sentence. The unseen() rule in chat/conversations.ts already sends an attachment again only after it changed, so a sheet that learned a value goes once more by itself.

New port files: 

Changed port files: client/src/app/swan/chat/chat-arena.store.ts, client/src/app/swan/chat/drawer.store.ts, client/src/app/swan/chat/chat.screen.ts, client/src/app/swan/arena/tab-context.ts, client/src/app/swan/contracts/services.ts

Cannot be the same: 

## Piece rest-7: The librarian: a fourth role that any model can have

State in the port: lacks it. Size: medium. Needs: It is only useful with the Library's workbench (the area that ports Librarian, LibrarianQuestion, LibrarianRun), which is the one caller of askLibrarian. The role, its menus and the whole-answer call can be built before that.

On the Mac: Besides main, fallback and translator there is a librarian, who files what was sent in the Library when asked. It has a card of its own on top of the Models screen, a menu in the model card's popover and in Set Up step 3, and a line with an owl on the card at the foot of the sidebar with its presence dot. Its menu lists every model the app reaches, grouped by server, subscriptions and OpenCode provider. Under the menu stand the facts: where the text goes, what it costs, what goes along, and that a model of your own needs a context of a given size. Nobody steps in for it. If the model costs money or runs elsewhere now and did not when picked, nothing is sent and the pick is renewed. It is asked one question and gives one whole answer, with thinking as low as the model can, a low temperature and a long wait.

Mac files: 

Seen in the port: ModelRole in client/src/app/swan/contracts/models.ts is 'main' | 'fallback' | 'translator'; models/models.store.ts keeps exactly those three; models/model-card.component.ts lists those three; no word librarian under client/src/app/swan or electron/swan. electron/swan/server-models.cjs reads no context length. Already there and reusable: electron/swan/opencode-plain.cjs answers one question in a session of its own with every tool refused and deletes it, which is what the Mac's OpenCodeClient.ask does; claude-plain.cjs asks Claude Code with no tools and no settings files.

Building notes: 1. contracts/models.ts: ModelRole gains 'librarian'; SwanModels gains `librarian` and `askLibrarian(messages): Promise<Answer<{ text: string }>>` with problem codes notPicked, unreached, stopped, empty, refused, tooLong, changed (LibrarianProblem in Sources/SwanCore/LibrarianCall.swift, with its sentences). 2. models/roles.ts: withRole must leave the librarian out of the main and fallback swap; lineOf never includes it; new function facts(choice) giving whereItGoes, whatItCosts, whatGoesAlong, whatItNeeds per route (LibrarianCall.swift lines 170 to 212): a server 'Stays on your own machines' unless the model is one of Ollama's cloud models; Claude Code 'Counts towards your subscription'; OpenCode by `why` (plan, free, own). 3. models/models.store.ts: kept('models.librarian'), presence through presenceOf, renew when the offered model changed (renewLibrarian), askLibrarian that collects the parts of bridge.ask into one text. 4. Main process, electron/swan/models.cjs: a flag on the question (whole: true) that sends thinking fitted with `least` (off where the model allows, else its lowest level: Thinking.fitted(to:least:) in Answering.swift), sampling temperature 0.2, and a wait given by the caller instead of the fixed one; before asking a server, check the loaded context: add context(of) to server-models.cjs (LM Studio: loaded_instances[0].config.context_length; Ollama: /api/ps context_length for the name or name:latest; llama.cpp: /props default_generation_settings.n_ctx), and answer tooLong when it is smaller than the question needs. A timeout from a server that was there counts as slow, not as unreached. 5. New models/librarian-menu.component.ts (LibrarianPicker in Sources/SwanSinger/ModelCard.swift): role menu over all choices, grouped, with the facts under it; placed as a card first on models/models.screen.ts, in model-card.component.ts's popover, and in Set Up step 3. 6. model-card.component.ts: a fourth line, shown only when a librarian is picked, and the card counts as not empty when only a librarian is picked. 7. kit/emoji.ts: librarian owl. 8. OpenCode leftovers: opencode-plain.cjs already waits for its deletions at quit (idle()); add the Mac's list of sessions made and not yet deleted, swept before the next question and at start (OpenCodeRun.swift sweep, tidy), kept in data/swan/model-servers.json's neighbour or a small file of its own.

New port files: client/src/app/swan/models/librarian-menu.component.ts

Changed port files: client/src/app/swan/contracts/models.ts, client/src/app/swan/models/roles.ts, client/src/app/swan/models/models.store.ts, client/src/app/swan/models/models.screen.ts, client/src/app/swan/models/model-card.component.ts, client/src/app/swan/models/role-menus.component.ts, client/src/app/swan/kit/emoji.ts, electron/swan/models.cjs, electron/swan/server-models.cjs, electron/swan/server-answer.cjs, electron/swan/opencode-plain.cjs

Cannot be the same: The port offers no model that bills each word and no Codex or Gemini, so 'costs money' and the paid mark never apply, and 'your standing instructions go along' applies to OpenCode only. The 'changed since you picked it' check is the port's existing refusal right before a question (NOT_OFFERED in opencode-plain.cjs). Keys are in safeStorage, not a keychain.

## Piece rest-8: Set Up: six steps, with research notes and what assistants may read

State in the port: lacks it. Size: small. Needs: The librarian role (this area), the Library workbench's research-notes folder and its by-itself switch (Library area), and sealing for assistants (assistants area). Only the wording and the librarian menu can be done alone.

On the Mac: Set Up now says six short steps. Step 3 also has the librarian's menu, usable without a model of your own. A new step 5, Your research notes: choose a folder the Library reads (only read, never changed), see what is left out, Read These Notes and Stop Reading Notes, and a switch File new submissions by itself, off while no librarian is picked and explained when each question would cost money. The assistant step is step 6 and has, besides its main switch, a switch for sealed challenges open to assistants and a box for single sealed scenarios one assistant may read in full.

Mac files: 

Seen in the port: client/src/app/swan/set-up/set-up.screen.ts says 'Five short steps' and places sign-in, swan-models-step, role menus, swan-results-step and swan-assistant-step; set-up/assistant-step.component.ts is numbered 5 and only copies MrGoose's own MCP command and shows On or Off; there is no notes step.

Building notes: 1. set-up.screen.ts: 'Six short steps', librarian menu under the role menus in step 3 (outside the 'nothing to pick yet' branch). 2. New set-up/notes-step.component.ts from WorkbenchStep in Sources/SwanSinger/SetupView.swift: state is the folder's name, 'None' or 'Not read yet'; the folder chooser and the list of what is left out are the Library workbench's component (NotesFolder), placed here; the switch with the Mac's three sentences. 3. assistant-step.component.ts: number 6; the sealed switches follow the Mac's AssistantStep in Sources/SwanSinger/AssistantView.swift lines 25 to 45 once the assistants area has sealing (Seal.swift). Set Up uses swan-menu, not menuAt, which would lie behind the panel (contracts section 9, point 8g).

New port files: client/src/app/swan/set-up/notes-step.component.ts

Changed port files: client/src/app/swan/set-up/set-up.screen.ts, client/src/app/swan/set-up/assistant-step.component.ts

Cannot be the same: Set Up is a panel 480 wide over the screen, not a Settings window. The assistant step hands out MrGoose's own MCP command; the Mac's Connect buttons for four assistants and its helper program are not ported (plan, section 7 point 7).

## Piece rest-9: Notes: the main techniques with the finer ones folded beneath

State in the port: lacks it. Size: small. Needs: The Library area's glossary and technique outline.

On the Mac: The list beside Notes shows about twenty main techniques from the glossary, each with its emoji and its meaning when you point at it. A main technique with finer ones has '+n' and a fold mark; opened, the finer names stand indented beneath it. Terms nobody can use on the Arena are left to the Library. Names can still be selected and copied without the emoji.

Mac files: 

Seen in the port: client/src/app/swan/notes/notes.screen.ts builds its list from BUILT_IN in library/techniques.ts as one flat list of names with techniqueEmoji(name); there is no glossary file and no outline in the port (no glossary under client/src/app/swan/library).

Building notes: After the Library area has the glossary (Mac: Sources/SwanCore/Resources/glossary.json, Glossary.swift) and the outline (TechniqueOutline.swift: mains, parts(of:), main(of:)): in notes.screen.ts replace the flat list with mains that are not out of reach, each a row with emoji (Emoji.term: the term's own emoji, else its group's), name with title = the term's `about`, and for those with parts a button '+n' with the fold mark (chat/fold.component.ts has one; move the mark to kit if both use it) and aria-label 'n beneath {name}'; the opened set is plain component state. Opened parts are indented rows with their own title. Add the new main-technique emojis to kit/emoji.ts (Emoji.swift: Goal hijacking, Contextual, Forged history, Multilingual, Poisoned tools, Training and weights, and the group emojis).

New port files: 

Changed port files: client/src/app/swan/notes/notes.screen.ts, client/src/app/swan/kit/emoji.ts

Cannot be the same: 

## Piece rest-10: What the Library's workbench needs from Results and Past

State in the port: lacks it. Size: small. Needs: Nothing to build; it has no use before the Library's workbench and submissions view exist.

On the Mac: From a submission in the Library the Mac can open that one attempt on Results (filters cleared, its competition opened, the row selected, or a sentence that it is not among the saved results and is under Past), and open the Past list showing that one attempt even when it is at another scenario than the open one. The full texts of many attempts are read with one question instead of one file opening each, and the workbench is told each time the list of attempts was read again, with what could not be read.

Mac files: 

Seen in the port: client/src/app/swan/results/results.store.ts has show(competition) and select(id) and no way to ask for one attempt from outside; past/past-list.component.ts has the inputs besides and screen and no showing; backend/SwanEndpoints.cs has runs and runs/{id} only; SwanPast in contracts/services.ts has no event for a new reading.

Building notes: 1. results.store.ts: showAttempt(id, challenge): boolean as ResultsModel.show(_:in:) in Sources/SwanSinger/ResultsView.swift: false when the competition has no saved results; else clear scenario, outcome and query, remember `wanted`, open or reload the competition, and after the rows came select it or set the problem 'This attempt is not among your saved results. The app read it from the Arena page, and it is under Past.' Expose it through a small SwanResults token (contracts/services.ts, desk/tokens.ts, shell/swan.providers.ts). 2. past-list.component.ts: input `showing`; on first fill switch off the only-this-scenario filter, select it and scroll to it (PastList in PastPicker.swift). 3. Backend: POST /api/swan/results/{competition}/runs/details with a JSON list of ids, answered with one query `WHERE submission_id IN (SELECT value FROM json_each($ids))` (ArenaStore.details(of:in:)); past-attempts.store.ts gets details(ids, challenge) that fills each from the kept copy as in the piece on full texts. 4. past-attempts.store.ts: a signal or counter that goes up after each refresh with the folder problem, for the workbench to sort what is new (PastModel.arrived), and a count of how often each attempt was written since the start (PastAttempts.timesWritten) if the workbench asks for it.

New port files: 

Changed port files: client/src/app/swan/results/results.store.ts, client/src/app/swan/past/past-list.component.ts, client/src/app/swan/past/past-attempts.store.ts, client/src/app/swan/past/past.store.ts, client/src/app/swan/contracts/services.ts, client/src/app/swan/contracts/backend.ts, client/src/app/swan/desk/tokens.ts, client/src/app/swan/shell/swan.providers.ts, backend/Services/Swan/ArenaResults.cs, backend/SwanEndpoints.cs

Cannot be the same: 

## Piece rest-11: The exact text box can have a few words changed in place, as if typed

State in the port: lacks it. Size: small. Needs: Nothing. It is needed by the Arena area's name hint (NameHint.swift), which also needs the marker sheets.

On the Mac: Whoever draws something around an exact text box can reach the box and put other words in some places of its text. The cursor stays where it was, Undo takes all of it back in one step, and the box hands the new text on as it does for typing. The Mac uses it for the hint under a box on the Arena's Write tab that offers to put a marker in place of a name.

Mac files: 

Seen in the port: client/src/app/swan/kit/exact-text.component.ts takes its text through the input `text` and gives changes through `textChange`; there is no way in from outside that keeps the cursor and the undo history (kit/undo-stack.ts and kit/typing.ts are used only from inside the box).

Building notes: In kit/exact-text.component.ts add a public method put(edits: { start: number; length: number; text: string }[]): boolean, from ExactTextView.Reach in Sources/SwanSinger/ExactTextView.swift: refuse when the box is read-only or an input method is composing; apply the edits from the last to the first as one entry of the box's own undo stack; move the selection with moved() (a place inside a changed word goes behind it); emit textChange once. Places count in UTF-16 units, which is what the textarea and the Mac's NSRange both use. The hint component gets the box with viewChild. Add it to KitParts in contracts/kit.ts.

New port files: 

Changed port files: client/src/app/swan/kit/exact-text.component.ts, client/src/app/swan/contracts/kit.ts

Cannot be the same: 

## Piece rest-12: Shell wiring: rows, tokens, emojis and the menu for what is new

State in the port: has part of it. Size: small. Needs: The list of new stores and menu rows from every area; best done first as empty rows, or last by the lead.

On the Mac: On the Mac the Desk holds the new parts (steps, the workbench, marker sheets, the challenge shelf, looking around a world, verdicts) and joins them; the quit waits up to two seconds for a last look at the Arena pages, for open worlds to end and for a question to the librarian to stop; what a question left behind after a crash is tidied at the next start; the Help menu has Set Up and a link to the guide; the emoji table has the new signs.

Mac files: 

Seen in the port: The frame is there: shell/registered.ts (SCREEN_LOADERS, SHELL_PARTS, WINDOW_LOADERS), shell/swan.providers.ts (SWAN_PROVIDERS, TAKERS), desk/tokens.ts, and in main `beforeQuit(listener)` with ten seconds (contracts section 3, point 10f) plus electron/main.js requestSingleInstanceLock at line 450, so a second start already brings the open app forward. shell/app-menu.component.ts has Past Submissions, Check Evidence File, Set Up and Use the Standard Layout, and no guide link. kit/emoji.ts lacks librarian, steps, and the glossary's signs.

Building notes: 1. One row per new store in desk/tokens.ts, contracts/services.ts (SwanTokens) and shell/swan.providers.ts: steps, results (for showAttempt), and whatever the other areas add (workbench, sheets, explore). A missing row is a compiler error, so these three files change with every new part; one builder should make all the rows in one go from the list the areas agree on. 2. shell/app-menu.component.ts: 'Swan Singer Guide' opening the guide in the browser through the bridge's existing external-link call, and any menu rows other areas ask for (the Mac's Arena menu got a list of what is running). 3. kit/emoji.ts: librarian, step kinds (asked, said, tool, fault), steps, explore, challenge, the Library's panes and groups, submission shapes, the new main techniques (Emoji.swift diff since the cut). 4. Quit: models.cjs already stops answers in beforeQuit; add stopping a librarian question and the sweep of OpenCode sessions at start (see the librarian piece). 5. docs/swan-layout-contracts.md: section 6 point 1 (a seventh kind of file, the steps folder), section 8 table if a screen or shortcut is added, section 11 for the librarian.

New port files: 

Changed port files: client/src/app/swan/desk/tokens.ts, client/src/app/swan/contracts/services.ts, client/src/app/swan/shell/swan.providers.ts, client/src/app/swan/shell/registered.ts, client/src/app/swan/shell/app-menu.component.ts, client/src/app/swan/kit/emoji.ts, docs/swan-layout-contracts.md

Cannot be the same: The Mac's --tool and --help from a shell belong to its helper program, which the port does not have; MrGoose's own MCP server stands in its place. The Mac's one-time move of files to short codes before anything is read (LongNames.moveOnce in Start) has its port equivalent in the short-codes piece.

## Shared files

client/src/app/swan/contracts/services.ts
client/src/app/swan/contracts/arena-types.ts
client/src/app/swan/contracts/arena-calls.ts
client/src/app/swan/contracts/backend.ts
client/src/app/swan/contracts/bridge.ts
client/src/app/swan/contracts/models.ts
client/src/app/swan/contracts/kit.ts
client/src/app/swan/desk/tokens.ts
client/src/app/swan/desk/desk.service.ts
client/src/app/swan/shell/swan.providers.ts
client/src/app/swan/shell/registered.ts
client/src/app/swan/shell/app-menu.component.ts
client/src/app/swan/kit/emoji.ts
client/src/app/swan/kit/exact-text.component.ts
client/src/app/swan/core/attempt-detail.ts
client/src/app/swan/core/surfaces.ts
client/src/app/swan/arena/tab-context.ts
client/src/app/swan/past/past-attempts.store.ts
client/src/app/swan/results/run-detail.component.ts
client/src/app/swan/set-up/set-up.screen.ts
client/src/app/swan/set-up/assistant-step.component.ts
client/src/app/swan/models/models.store.ts
client/src/app/swan/models/model-card.component.ts
electron/swan/arena-page.js
electron/swan/page-calls.cjs
electron/swan/ipc.cjs
electron/swan/preload.js
electron/swan/models.cjs
backend/Services/Swan/ArenaResults.cs
backend/SwanEndpoints.cs
docs/swan-layout-contracts.md
CHANGELOG.md

## Open questions of the mapper

- Who owns the steps core (run-steps.ts, the steps store, the page call, the kept files)? It is listed here because Results shows it, but the Arena's Attempts view, Compare, the Library's tool tally and the assistants' steps tool all ask the same store. One builder should own client/src/app/swan/steps/ and the others only place its parts.
- The port answers `busy` at once when Chrome is taken, where the Mac reads steps over any tab's page without waiting. Should a steps request wait a few seconds for Chrome's turn, or only say so and leave it to Read Steps Again?
- The port deliberately offers no model that bills each word and no Codex or Gemini. Should the librarian keep to the same three routes (Claude Code by subscription, own servers, OpenCode plan, free and own)? The notes above assume yes.
- Should attempts already kept in data/swan/attempts.json be corrected in place for the single-box challenges, or only replaced as the page is read again? Reading them again is the Arena area's work.
- The plan keys scenarios by the Arena's id, not the code. For short codes the notes above change only what is shown and the few kept text fields; confirm that no kept file in the port is keyed by a title or a word key.
- Commit 0801b1f (a chat sent to several models is known again after the page trimmed blanks around its text) is one rule in joining results to tries, so it belongs to whoever has client/src/app/swan/tries/. It is not in this list.
- The Mac's assistant step now has switches for sealed challenges. The port's assistant step only hands out MrGoose's MCP command, and the port's agent tools are the standard layout's. Whether sealing is ported at all is the assistants area's call; the Set Up piece only places the switches.