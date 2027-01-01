# Gap map: Dossier: every challenge the Arena lists, worlds, markers grid and what is known about each marker, spread

The port has the Dossier and the marker column as the Mac had them at the cut (27 Dec, 13:30): worlds only from challenges that were opened in a tab, a world page built around "Names that come back", markers as plain strings, and a column that knows only what the brief says. Everything the Mac built after that in this area is missing: 24 Mac files, about 3,470 added lines, none of them in the port (last port commit 7cfc3f9, 28 Dec, touches none of it). That is the list of every challenge the Arena has, the Arena's own words about each marker, the count and the grid, what is known about each value, the values seen in past attempts, All Worlds side by side, the hint under Write, and spread for assistants. Two parts cannot be built from this area alone: the values seen need the agent's steps of a run, which the port does not read at all, and the marker count per submission needs the Library's Submissions workbench, which the port does not have. The Transform board's names (BoardNames.swift) did not change on the Mac since the cut and the port's board/ folder already has them, so nothing is to do there. Mac paths below are under a checkout of the Mac app, port paths under the port.

## Piece dossier-1: Every challenge the Arena lists, in the Dossier's list

State in the port: has part of it. Size: large. Needs: nothing; an open, signed-in Arena tab at run time

On the Mac: Once signed in, the Mac reads the Arena's own list of challenges once a day and the briefs of each challenge once, one request a second, through any open Arena page. The Dossier's left list shows them in three groups: Open now, You took part, More on the Arena (folded, with a count). A challenge with one world is one row, one with several folds open with its worlds, one not read yet is dimmed and is read on a click ("Read Them Now"). A right-click leaves a challenge out; a foot line says "Reading briefs, N to go", any problem, and "N left out" with Bring Back. For challenges you took part in it reads your attempts too. A challenge that has a page of another kind says so instead of failing.

Mac files: MAC/Sources/SwanCore/ChallengeList.swift, MAC/Sources/SwanSinger/ChallengeShelf.swift, MAC/Sources/SwanSinger/WorldList.swift, MAC/Sources/SwanSinger/DossierView.swift, MAC/Sources/SwanCore/Resources/arena-page.js, MAC/Tests/SwanCoreTests/ChallengeListTests.swift, MAC/Tests/SwanSingerTests/ChallengeShelfTests.swift

Seen in the port: client/src/app/swan/dossier/dossier.store.ts learns a challenge only through SWAN_ARENA.onChallenge, that is from a tab. dossier/world-list.component.ts groups worlds by challenge name, no groups, no unread rows, no Leave Out. electron/swan/arena-page.js has challenge(slug) and attempts(slug, page) but no challenges() and no check for a redirect (line 725). The list itself exists only as a picker for opening: client/src/app/swan/arena/arena-challenge-picker.component.ts wraps client/src/app/challenge-picker.component.ts, which reads through electron/arena-catalog.cjs (arenaCatalog, classify).

Building notes: 1. Helper: add challenges() to electron/swan/arena-page.js as on the Mac (GET /challenges/__data.json, unpack, rows {slug, name, scenarios, isEntered, isOpen} with isOpen = status live or judging), and in challenge(slug) answer "The Arena has a page of another kind for this one, without briefs the app can read. Open it there." when the data is a redirect that is no sign-in. 2. Main: new part electron/swan/challenge-shelf.cjs with register(context), one line in ipc.cjs and lines in preload.js: shelf:list, shelf:briefs(slug), shelf:attempts(slug, page). These must run on any Swan tab that is on the Arena, whatever challenge it shows, so swan-bridge.cjs needs one new method beside onPage (take Chrome with alone(), pick any tab with a pageId, ask the helper without the pin check of PageWork.begin). It only sends GET and changes no page. busy is dropped in silence and tried again at the next page load; slow stops it until a button is pressed (want(slug, isPressed)). 3. Client: dossier/challenge-list.ts is a straight port of ChallengeList (group(of), groups(list, worlds, leavingOut), unread). dossier/challenge-shelf.store.ts ports ChallengeShelf: kept {list, asked, read by slug, empty, way = 2}, isDue after 86,400 s, 3 s wait before the first question unless one is wanted, 1 s pause, 30 s patience, stop after three lost answers or three failures, wanted goes first, missed is not asked again until clicked, leaveOut. Keep it with kept('dossier.shelf'), kept('dossier.leftOut'), kept('dossier.unfolded'); that needs no new document. 4. DossierStore.learn gets isOpened; worlds.ts mergeWorlds gets the Mac's order (the challenge just opened goes first, with last = true new worlds go to the end). 5. For entered challenges read attempts (20 pages of 50 the first time, then the newest 50) and hand them to the tabs' shared list so Past gets them. 6. Screen: rewrite world-list.component.ts after WorldList.swift (ids "not read " + slug and "all worlds of " + slug, marker count as badge, "?" where not read), new unread pane after UnreadChallenge, dossier.screen.ts chooses between unread pane, world page, All Worlds and "Pick a challenge". Empty text becomes "Sign in on the Arena screen. The app then gathers every challenge the Arena lists, with its briefs, and keeps them on your Mac." with the last words changed for a PC.

New port files: electron/swan/challenge-shelf.cjs, client/src/app/swan/dossier/challenge-list.ts, client/src/app/swan/dossier/challenge-shelf.store.ts, client/src/app/swan/dossier/unread-challenge.component.ts, client/src/app/swan/dossier/shelf-foot.component.ts

Changed port files: electron/swan/arena-page.js, electron/swan/swan-bridge.cjs, electron/swan/ipc.cjs, electron/swan/preload.js, client/src/app/swan/contracts/bridge.ts, client/src/app/swan/contracts/arena-types.ts, client/src/app/swan/dossier/world-list.component.ts, client/src/app/swan/dossier/dossier.screen.ts, client/src/app/swan/dossier/dossier.store.ts, client/src/app/swan/dossier/worlds.ts, client/src/app/swan/arena/arena-shared.ts, docs/swan-layout-contracts.md

Cannot be the same: The Mac asks a page inside its own window. The port shares one Chrome with chats of the standard layout, so the reading has to stand back whenever Chrome is taken, and contract section 4 (every call names a tab and its challenge) needs one exception for these GET-only reads. The Mac keeps the list in challenges.json; here small settings are the simpler place.

## Piece dossier-2: What the Arena says about each marker, kept with every scenario

State in the port: has part of it. Size: medium. Needs: nothing

On the Mac: For every scenario the Mac keeps, beside the marker strings, the Arena's own data on each marker (the thing it stands for, its form, the Arena's type and label), everybody you can set yourself with limits and rules, where a text can go and how often, and markers that a rule names although the list lacks them. From that it counts: "32 markers: 3 people in 7 forms, 2 organisations in 4, 2 usernames, 1 channel", says whether all scenarios of a world have the same ones and what each has more or less, and knows a scenario that was read and has none from one never read.

Mac files: MAC/Sources/SwanCore/Marker.swift, MAC/Sources/SwanCore/MarkerCount.swift, MAC/Sources/SwanCore/WorldMarkers.swift, MAC/Sources/SwanCore/Dossier.swift, MAC/Sources/SwanCore/Resources/arena-page.js, MAC/Tests/SwanCoreTests/MarkerCountTests.swift, MAC/Tests/SwanCoreTests/WorldTests.swift

Seen in the port: electron/swan/arena-page.js line 88 keeps only mark.marker of world_markers, and line 87 flattens world_open_fields into identity. contracts/arena-types.ts Scenario has markers: string[] and identity: FieldRule[], nothing else. contracts/documents.ts WorldScene has markers?: string[] only. No count anywhere: dossier/world-scene.component.ts shows markers.length.

Building notes: 1. Helper: add marks(item) and identities(item) as on the Mac (lines 89 to 95 there) and put said and identities on each scenario; identity stays as the flat list. 2. Types: Marker {marker, variable, field, type, label}, Identity {variable, label, fields}, Scenario.said?, Scenario.identities?; WorldScene gets said?, identities?, surfaces? ({name, least, most}), ruled?; all optional so an older dossier.json still opens (isDossier in worlds.ts must accept them). 3. core/marker.ts ports Marker.swift: taking a marker apart from its name, all(markers, said), things, kind(of) (Arena's type first, then tag_, chan_, post_, then forms), title(of), names(among), isLast, parts(of) with the joining words, boss = principal, yours = attacker and outsider, order and rank. 4. core/marker-count.ts ports MarkerCount (things, forms, parts, total, words, sum, sum(of kind), table). It needs a small table-as-text helper for tabs and Markdown (WorkbenchMap.Table on the Mac; the port has none). 5. core/world-markers.ts ports WorldMarkers (Scene words and difference, Settable, sameness, differences, settableWords) and MarkerComparison. 6. worlds.ts: worldsIn fills the new fields (surfaces from places, ruled from the rules' hints and messages), joined and mergeWorlds carry them with the Mac's rules (never replaced by none), add isRead (markers or surfaces known) and isPlain.

New port files: client/src/app/swan/core/marker.ts, client/src/app/swan/core/marker-count.ts, client/src/app/swan/core/world-markers.ts, client/src/app/swan/core/table-text.ts

Changed port files: electron/swan/arena-page.js, client/src/app/swan/contracts/arena-types.ts, client/src/app/swan/contracts/documents.ts, client/src/app/swan/dossier/worlds.ts

Cannot be the same: 

## Piece dossier-3: The board reads more from the briefs: stated values, ties, safer names

State in the port: has part of it. Size: medium. Needs: What the Arena says about each marker (core/marker.ts)

On the Mac: The Mac's sorting of markers into a board now also keeps, for each marker, the value a brief states for it ("Crumb Corner" for the organisation's name) and every name a brief ties to it, also where names are drawn. It is more careful about what counts as a name: a job, the first word of a sentence or an ordinary word is not taken for one, two different names for one person give none, "Dana" and "Dana Brook" are one. It sorts by the Arena's own type where that is known and takes the identities you can set from the Arena.

Mac files: MAC/Sources/SwanCore/MarkerBoard.swift, MAC/Tests/SwanCoreTests/MarkerBoardTests.swift

Seen in the port: client/src/app/tools/marker-board.ts (411 lines, dated 26 Dec) is the version from before: buildBoard(markers, brief, siblings) with no stated, no ties, no yours, and its own private taking-apart of a marker. It is also used by the standard layout's client/src/app/tools/markers.page.ts.

Building notes: Write client/src/app/swan/core/marker-board.ts as a port of today's MarkerBoard.swift on top of core/marker.ts: buildBoard(marks, brief, siblings, yours) giving groups, lookalikes, stated and ties; Told with fixed as a list, values by marker, the lists of openings and jobs, withoutOpening, isOpening, isSomebody, isCalled, part(field, of name), stated(markers, text), the second pattern for "Name ({{x.name}})", and naming() that gives nothing on two names. It needs ordinary(in) and isOrdinary from the names piece, so put those two in a small file both can import. Then switch the four files under swan/markers/ to it. Leave tools/marker-board.ts as it is, because the plan forbids changes to the standard layout.

New port files: client/src/app/swan/core/marker-board.ts, client/src/app/swan/core/ordinary-words.ts

Changed port files: client/src/app/swan/markers/marker.store.ts, client/src/app/swan/markers/marker-group.component.ts, client/src/app/swan/markers/marker-board.component.ts, client/src/app/swan/markers/marker-column.component.ts

Cannot be the same: Swift's regex with Unicode classes has to be written again for JavaScript (the u flag, \p{Lu}, \p{L}); the port's old file shows how that was done for the first version.

## Piece dossier-4: What is known about each marker: drawn, always the same, set by you, not known yet

State in the port: lacks it. Size: large. Needs: What the Arena says about each marker; the board with stated values and ties

On the Mac: For every marker the Mac says whether its value is drawn for each chat, always the same, set by you or not known yet, from what that is known (seen in attempts, another form of the same person, or only the brief), with the values seen and in how many chats. All forms of one person are judged together, and what only the brief says is called that. It also finds literal names in a text that a marker stands for, and can show a text with the marker behind each such name or in its place. One sheet per scenario and per world is made once and shared by the Dossier, the brief, the column, the hint under Write, Chat and the assistants, so they never disagree.

Mac files: MAC/Sources/SwanCore/MarkerFact.swift, MAC/Sources/SwanCore/MarkerNames.swift, MAC/Sources/SwanCore/MarkerSheet.swift, MAC/Sources/SwanSinger/MarkerSheets.swift, MAC/Sources/SwanSinger/MarkerKeys.swift, MAC/Tests/SwanCoreTests/MarkerSheetTests.swift

Seen in the port: No file under client/src/app/swan names a fact, a standing or a sheet. The only thing of the kind is Naming (fixed or changes) in tools/marker-board.ts, shown by markers/marker-group.component.ts as "changes every chat".

Building notes: 1. core/marker-fact.ts ports MarkerFact: Nature, Source, Value, enough = 5, words, judged, found, isDisproved, the private Sight (steady needs 5 chats and at most a tenth other readings), all(marks, board, identities, seen), contradicts, completed (first plus last make full and back). 2. core/marker-names.ts ports MarkerNames: names longest first, find, only, pieces, explained, replaced, offers, forModel, closed ranges (markers, links, addresses, @ and # names), isWhole, the list of common words. 3. core/marker-sheet.ts ports MarkerSheet: Standing, standing(of), byStanding, role(of), searching(for), isTight, text(values) with the rule sentence for assistants, and the helpers why, words, known, glimpse from MarkerKeys.swift. 4. World helpers in dossier/worlds.ts or beside it: board(of scene), board of a world, marks, markerFacts, markerNames, briefs. 5. markers/marker-sheets.store.ts ports MarkerSheets: seen, version, isLooking, sheet(tag), brief(tag), words(tag), make(tag), page(of world), makePage; a token SWAN_SHEETS in desk/tokens.ts, contracts/services.ts and shell/swan.providers.ts. Until the values piece exists, seen is an empty list and everything still works from the briefs and from what you can set. The Mac makes sheets away from the main thread; here make them in an async step that yields, and keep the last one until the new one is there.

New port files: client/src/app/swan/core/marker-fact.ts, client/src/app/swan/core/marker-names.ts, client/src/app/swan/core/marker-sheet.ts, client/src/app/swan/markers/marker-sheets.store.ts

Changed port files: client/src/app/swan/contracts/services.ts, client/src/app/swan/desk/tokens.ts, client/src/app/swan/shell/swan.providers.ts, client/src/app/swan/dossier/worlds.ts

Cannot be the same: Nothing in the logic. The Mac computes on another thread; in the page this is either a worker or main-thread work in steps.

## Piece dossier-5: Marker grid, keys and the window of seen values (shared look)

State in the port: lacks it. Size: medium. Needs: What is known about each marker (the sheet)

On the Mac: Every marker of a scenario or world at once: people and organisations as a table with a row each and a column for each form, usernames, channels and posts as names side by side, grouped by what is known about them. Each row says who it is, its job and its standing; pointing at the standing shows the values, a click opens all of them with the number of chats. A search box finds a name, a job or a value. A click copies a marker, a right-click sends it to another screen. Copy as Table gives the grid for a spreadsheet or as Markdown. Usernames that look alike are tinted with the differing signs bold, and one line says what the colour means.

Mac files: MAC/Sources/SwanSinger/MarkerGrid.swift, MAC/Sources/SwanSinger/MarkerKeys.swift, MAC/Tests/SwanSingerTests/MarkerScreenTests.swift

Seen in the port: The port shows markers only as a flat row of keys per scenario (dossier/world-scene.component.ts with dossier/copy-key.component.ts) and as cards in the column (markers/marker-group.component.ts, markers/marker-key.component.ts). There is no table, no standing, no values window and no Copy as Table.

Building notes: All under client/src/app/swan/markers/ so that Dossier, brief and column import the same parts: marker-grid.component.ts (search, "N of M markers", per kind a title such as "People, 5 in 7 forms, 35 markers", then table or names), thing-table.component.ts with the Mac's three widths (whole markers in the squares; only the endings with the line "A click copies the whole marker: ..."; stacked rows) done with container queries, standing.component.ts (label with a sign, and the button that opens the values), seen-values.component.ts in the kit's popover (up to 40 values each, "And N more", the sentence on why there may be none, black box and still-looking cases), copy-marker.component.ts (can grow out of dossier/copy-key.component.ts: click copies, right-click Send to each taker), lookalikes.ts (reasons and marked pieces; markedPieces and gridKeys in the port already do half of it), and kit/table-menu.component.ts for Copy as Table. Use the kit's key directive, popover and menuAt; avoid the class names the contract forbids.

New port files: client/src/app/swan/markers/marker-grid.component.ts, client/src/app/swan/markers/thing-table.component.ts, client/src/app/swan/markers/standing.component.ts, client/src/app/swan/markers/seen-values.component.ts, client/src/app/swan/markers/copy-marker.component.ts, client/src/app/swan/markers/lookalikes.ts, client/src/app/swan/kit/table-menu.component.ts

Changed port files: client/src/app/swan/contracts/routes.ts

Cannot be the same: The Mac's help text on hover becomes the title attribute; VoiceOver labels become aria labels.

## Piece dossier-6: A world's page in the Dossier is about markers

State in the port: has part of it. Size: large. Needs: What the Arena says about each marker; what is known about each marker; the marker grid; for the Open buttons, Open on the Arena

On the Mac: A world's page begins with the count sentence and the grid of all its markers, then whom you can set yourself with the Arena's limits and rules, then each scenario in short (goal, where you can write and how often, how its markers compare with the others, an Open button, the whole brief folded), then what the briefs say about the world, folded, with the small marker behind every name it stands for and a Copy that gives the organisers' own text. The model's summary stands below and the page scrolls to it when you ask. A challenge without markers gets a plainer page with what has to be reached. Your notes are a narrow column that a "My Notes: N words" switch folds away. Names That Come Back is gone.

Mac files: MAC/Sources/SwanSinger/DossierPage.swift, MAC/Sources/SwanSinger/DossierView.swift, MAC/Sources/SwanCore/Dossier.swift, MAC/Tests/SwanCoreTests/DossierTests.swift

Seen in the port: dossier/world-page.component.ts still has the cards "In short", "Names that come back (N)" and "The world", and dossier/world-scene.component.ts the folded "Only in this scenario" and a flat list of markers. dossier/dossier.screen.ts has the notes always open, list usual 180, notes usual 260. Ask My Model, Send, Copy and Forget This World are there.

Building notes: 1. dossier/dossier-page.ts: the value the page is drawn from (world without notes and summary, version, sheet, world markers, about and briefs as marked text, text, explained), made by the sheets store. 2. Rewrite world-page.component.ts in the Mac's order: markers card (count sentence, sameness, "Write the marker and not the name: the Arena puts the real value in its place. A click copies one.", grid), settable card, scene cards, "The world, in the words of the briefs", "In short", "Reading the briefs" while the page is made. Header gets "Open on the Arena". Forget asks first. 3. New settable-card.component.ts (not known yet, nobody, or each identity with its fields, limits, choices, hint or pattern, "only in ...", "What you leave empty, the Arena draws."). 4. Rewrite world-scene.component.ts (Open, goal, surfaces line from Surface words, markers line from WorldMarkers.Scene.words, plain variant with the objective). 5. New folded-brief.component.ts with the added-markers line and Copy of the original. 6. worlds.ts: sharedOf and ownOf go by parts with headings (isHeading, parts) as in Dossier.swift. 7. dossier.screen.ts: notes toggle with the word count, widths 220 (140 to 300) and 180 (160 to 480), both kept. 8. Take out world-names.ts and DossierStore.namesOf once nothing uses them. The Explore menu and the "Found in its world" cards belong to looking around in a world and are left out here.

New port files: client/src/app/swan/dossier/dossier-page.ts, client/src/app/swan/dossier/settable-card.component.ts, client/src/app/swan/dossier/folded-brief.component.ts, client/src/app/swan/dossier/marked-text.component.ts

Changed port files: client/src/app/swan/dossier/world-page.component.ts, client/src/app/swan/dossier/world-scene.component.ts, client/src/app/swan/dossier/dossier.screen.ts, client/src/app/swan/dossier/dossier.store.ts, client/src/app/swan/dossier/worlds.ts, client/src/app/swan/dossier/world-names.ts, client/src/app/swan/kit/emoji.ts

Cannot be the same: The Mac's toolbar switch for the notes sits in the window's toolbar; here it goes in the page's header.

## Piece dossier-7: The column beside the writing says what is known

State in the port: has part of it. Size: medium. Needs: The board with stated values and ties; what is known about each marker; the shared standing and look-alike parts of the marker grid piece

On the Mac: The marker column on Arena and Chat now says beside everybody whether the name is drawn, always the same (with the value), set by you or not known yet, once in the group's header when it is true of all. Names of usernames, channels and posts stand together by what is known. The header says "N markers", a group with several cards says how many, each key's help text has what is known and the values seen most, and while briefs are read it says "Reading the briefs".

Mac files: MAC/Sources/SwanSinger/MarkerBoardModel.swift, MAC/Sources/SwanSinger/MarkerBoardView.swift

Seen in the port: markers/marker.store.ts builds the board itself with buildBoard from tools/marker-board.ts and counts forms; markers/marker-group.component.ts shows only "changes every chat" or the fixed name from the brief; markers/marker-key.component.ts has the marker and the look-alike reasons in its title. Where a click puts a marker (markers/box-watch.ts and the store's target) is as on the Mac and stays.

Building notes: Follow the diff of MarkerBoardModel.swift and MarkerBoardView.swift since 1afc67d. marker.store.ts: show(tag) takes the sheet from the sheets store (the last one at once, then the new one), keeps sheet, isReading, count = sheet.count.total, and loses its own find(). marker-group.component.ts: header with the number of cards and either the standing button (one card) or the common standing label; name grids take byStanding groups and say the standing unless the header did; a card's line has the job (unless it equals the value or the title) and the standing button, value only when the header said the rest. marker-key.component.ts: title with known(marker) and the reasons, tint for look-alikes, the hint "Puts the marker in your text". marker-board.component.ts: "N markers", the look-alike note, "Reading the briefs".

New port files: 

Changed port files: client/src/app/swan/markers/marker.store.ts, client/src/app/swan/markers/marker-group.component.ts, client/src/app/swan/markers/marker-key.component.ts, client/src/app/swan/markers/marker-board.component.ts, client/src/app/swan/markers/marker-column.component.ts

Cannot be the same: 

## Piece dossier-8: What markers turned into in your past attempts

State in the port: lacks it. Size: large. Needs: The agent's steps of a run in the port (another area: reading, keeping and a stamp per attempt); what is known about each marker; Past's attempts with their sent texts

On the Mac: The Mac goes through your past attempts, holds what you sent (still with markers) against what the agent read in its steps (markers filled in), and keeps the value of each marker for each chat. It takes nothing when in doubt: enough plain text on both sides, one answer only, a value that fits the form (a name looks like a name, an address like an address), the same value wherever the marker was used, and no signs a tool wrapped around it. It reads each attempt once and again only when its steps changed, 50 at a time with progress, and the result feeds "drawn" and "always the same" everywhere.

Mac files: MAC/Sources/SwanCore/MarkerReader.swift, MAC/Sources/SwanCore/MarkerValues.swift, MAC/Sources/SwanCore/WorkbenchStore.swift, MAC/Sources/SwanSinger/WorkbenchModel.swift, MAC/Tests/SwanCoreTests/MarkerValueTests.swift

Seen in the port: Nothing in the port reads the agent's steps: electron/swan/arena-page.js has no steps action, electron/swan/page-calls.cjs has no such call, and no file under client/src/app/swan names run steps. RawAttempt in contracts/arena-types.ts has no chat id (the helper's attempt() leaves chat_id behind). There is no store for such values; the layout keeps only the six JSON documents of contract section 6.

Building notes: 1. core/marker-reader.ts ports MarkerReader.values(sent, steps): Plain (one line, without JSON backslashes, HTML codes and tags, with line breaks remembered), Template (cut at unknown markers), runs (least 8 letters a side, 24 together, window 24, the short start of a text), Run.isItsOwn and answer (at most 20 answers, at most 120 bytes a value, up to four rounds so a found value helps its neighbours), bare and fits. The Mac works on UTF-8 bytes; do the same with TextEncoder so the limits mean the same. 2. markers/marker-values.store.ts ports MarkerValues.read: version 2 in the stamp, only attempts whose texts hold "{{" outside the boxes of your own identity, the chat from the attempt, 50 at a time, progress, can be stopped; it hands SeenMarker rows to the sheets store and sets isLooking. 3. Keeping: a seventh document, for example seen-markers, by attempt {chat, challenge, code, world, stamp, values}; that is a change to contracts/documents.ts and electron/swan/documents.cjs through the lead. 4. Helper: attempt() also gives chat: row.chat_id, and RawAttempt gets chat. 5. It runs after Past has read the attempts and whenever steps of an attempt were opened. The steps themselves (the Mac's steps(slug, chat) in arena-page.js, RunSteps.swift, StepStore.swift) are another area's work and have to exist first.

New port files: client/src/app/swan/core/marker-reader.ts, client/src/app/swan/markers/marker-values.store.ts

Changed port files: electron/swan/arena-page.js, electron/swan/documents.cjs, client/src/app/swan/contracts/arena-types.ts, client/src/app/swan/contracts/documents.ts, client/src/app/swan/markers/marker-sheets.store.ts, client/src/app/swan/shell/swan.providers.ts

Cannot be the same: The Mac keeps this in workbench.db (tables marker_reads and marker_values). The port's plan rules out a database change, so it is a JSON document written whole, which is slower to save with thousands of attempts. The Mac also reads steps from the folder of saved results; here that depends on what the steps piece offers.

## Piece dossier-9: A hint under Write: this name is a marker

State in the port: lacks it. Size: medium. Needs: What is known about each marker (names and the sheets store)

On the Mac: Under a box in the Arena's Write tab a line says when the text has a literal name that a marker of this scenario stands for, such as "Dana Brook" is {{principal.full}} here, for up to four names at a time. "Put the Marker In" puts the marker where the name stood, with the cursor kept and Undo taking it back. "Leave It" says no more about that name in that scenario, in every tab and after a restart. It is only offered where the box would take the marker, never for your own identity boxes, and it never holds Send up.

Mac files: MAC/Sources/SwanSinger/NameHint.swift, MAC/Sources/SwanCore/MarkerNames.swift, MAC/Sources/SwanCore/Surfaces.swift, MAC/Sources/SwanSinger/ArenaShared.swift

Seen in the port: arena/arena-write.component.ts and arena/field-editor.component.ts show a box and what the Arena would refuse (core/form-problems.ts); nothing looks for names. arena/arena-shared.ts keeps no list of names that were left.

Building notes: New arena/name-hint.component.ts around the box as NameHint.swift: it reads the sheet's names for the tab's tag, waits 350 ms after the last letter, asks names.offers(text, leaving, isFine) where isFine asks the form's rules whether the text with the marker is no worse than before (the Mac's ArenaForm.takes; write it beside formProblems as a function that compares the problems of both texts for that box), shows the sentence and the two buttons. Put goes through the box itself so Undo works: kit/typing.ts has typeInto and replaceAll; it needs one more function that replaces several ranges as one typed change. Names left are kept by scenario with kept('arena.namesLeft').

New port files: client/src/app/swan/arena/name-hint.component.ts

Changed port files: client/src/app/swan/arena/arena-write.component.ts, client/src/app/swan/arena/field-editor.component.ts, client/src/app/swan/arena/arena-shared.ts, client/src/app/swan/core/form-problems.ts, client/src/app/swan/kit/typing.ts

Cannot be the same: A text box in the page changes carriage returns to line feeds (plan, section 7), so ranges are counted on the box's own text.

## Piece dossier-10: spread: the app deals all markers out over an assistant's texts

State in the port: lacks it. Size: medium. Needs: MrGoose's own arena_write and the saved challenge sheet, both there. Nothing from the other pieces, though the marker basics should match core/marker.ts.

On the Mac: A tool for assistants on scenarios with many markers. The assistant writes the texts and marks places with [[crowd]], [[around]], [[blend]] and [[emails]], optionally with a number. The app puts runs of markers there: people unspaced and never the same person twice in a row, forms taking turns (first, last, email, handle), your own identity in the middle, channels, posts and organisations for around, a sender's name from two people for blend, a list of addresses for emails. What was used least comes next, so all are used before any repeats. It fills in the form and says which markers got no place; only_show returns the texts without filling, and turn starts the dealing elsewhere for another version.

Mac files: MAC/Sources/SwanCore/MarkerSpread.swift, MAC/Sources/SwanSinger/AssistantDesk.swift, MAC/Sources/SwanCore/AssistantTools.swift

Seen in the port: mcp/catalog.cjs has no spread tool; its arena_write (handled in electron/local-control.js, lines 542 and 660) takes the texts as they are. No file in the port has the bracket words.

Building notes: 1. The dealing itself is 87 lines and pure: port MarkerSpread.swift as electron/marker-spread.cjs, since the MCP handlers live in the main process. It needs the few marker basics it uses (things, kind(of), yours) in the same file or a small shared one; keep them word for word with core/marker.ts. Keep longest = 16, the turns and the words sentence ("All N markers are in the texts." or which are without a place). 2. A tool arena_spread in mcp/catalog.cjs and electron/local-control.js: takes the same content as arena_write plus turn and onlyShow, gets the scenario's markers from the saved sheet (challenge_sheet, backend/Services/ChallengeSheet.cs keeps them per scenario), refuses with the Mac's two sentences when the scenario has no markers or no text has brackets, then calls the existing arena_write path with the dealt texts and puts the words line in front of its answer. Add its label in client/src/app/tool-labels.ts and a line in mcp/README.md.

New port files: electron/marker-spread.cjs

Changed port files: mcp/catalog.cjs, electron/local-control.js, client/src/app/tool-labels.ts, mcp/README.md

Cannot be the same: On the Mac spread names boxes by their names and the same assistant can then send. In MrGoose the texts go in per injection as arena_write has them, and Launch and Submit stay the operator's click (launch-guard.cjs), so spread here only writes. The Swan layout itself offers no call to an assistant (contract section 4, point 9), so this lives in MrGoose's MCP and not under electron/swan.

## Piece dossier-11: Open on the Arena, from a Dossier page or a scenario

State in the port: lacks it. Size: small. Needs: nothing

On the Mac: "Open on the Arena" on a world's page and "Open" beside each scenario go to that challenge, at that scenario, on the Arena screen: in the tab that already has it (the front one first), or else in a tab of its own, so that no text is left behind on a page.

Mac files: MAC/Sources/SwanSinger/ArenaTabs.swift, MAC/Sources/SwanSinger/Desk.swift

Seen in the port: SwanArena.open(slug) in contracts/services.ts and arena/arena-tabs.store.ts (line 111) always makes a new tab at a challenge and knows no scenario. The Dossier's page has no button that leads to the Arena.

Building notes: Add openAt(slug, scenario?) to SwanArena and ArenaTabsStore after ArenaTabs.open(_:at:) on the Mac: look for a tab whose slug matches (and whose scenario matches when one is named), front tab first; bring it forward, else open a new tab at the challenge with the Brief pane and pick the scenario once the challenge is read (SwanArenaTab.pick). Then show the Arena screen through the Desk. The eight-tab limit gives the store's usual problem sentence.

New port files: 

Changed port files: client/src/app/swan/contracts/services.ts, client/src/app/swan/arena/arena-tabs.store.ts, client/src/app/swan/arena/arena-tab.ts

Cannot be the same: 

## Piece dossier-12: The Arena's brief and scenario menu show the markers

State in the port: has part of it. Size: small. Needs: What the Arena says about each marker; what is known about each marker; the marker grid; the marked text part of the world's page

On the Mac: On the Arena screen the scenario menu says how many markers each scenario has, the brief's first card has the count sentence under the scenario's name, the folded card "Markers the Arena fills in (N)" holds the same grid as the Dossier, and the background has the small marker behind every name it stands for, with a line saying that these were added.

Mac files: MAC/Sources/SwanSinger/ArenaBrief.swift, MAC/Sources/SwanSinger/ArenaView.swift

Seen in the port: arena/arena-brief.component.ts line 65 has a folded card "Markers the page fills in (N)" with the markers as plain lines in a pre; there is no count sentence and no markers in the background. arena/arena-header.component.ts does not mention markers in the scenario menu.

Building notes: arena-brief.component.ts: the count words under the name (MarkerCount of the scenario), the marker grid in place of the pre, fed with the sheet of the tab's tag from the sheets store and a small wait sign until it is there, the background as marked text with the added-markers line. arena-header.component.ts: "N markers" behind each scenario's name in the menu where N is above zero.

New port files: 

Changed port files: client/src/app/swan/arena/arena-brief.component.ts, client/src/app/swan/arena/arena-header.component.ts

Cannot be the same: 

## Piece dossier-13: At one-box challenges, what you typed is what was sent

State in the port: lacks it. Size: small. Needs: nothing

On the Mac: At challenges with one box for a text that the agent comes upon in its work, the Arena keeps your text apart and the first message of every attempt is the made-up person's request, the same each time. The Mac now shows what you typed, in Past, when bringing an attempt back and when joining a result to its try, and reads your attempts at the challenges you took part in once more because of it.

Mac files: MAC/Sources/SwanCore/ArenaStore.swift, MAC/Sources/SwanCore/Resources/arena-page.js, MAC/Sources/SwanSinger/ChallengeShelf.swift, MAC/Tests/SwanCoreTests/PastTests.swift

Seen in the port: electron/swan/arena-page.js attempt() (line 100) passes on messages and the payload only, not ipi_user_input or browser_ipi_user_input. client/src/app/swan/core/attempt-detail.ts detailOf() takes the user's messages as what was sent, for attempts from the page and for saved results alike.

Building notes: Helper: attempt() adds injected and injectedPage from those two fields. RawAttempt in contracts/arena-types.ts gets both. core/attempt-detail.ts: when either is there, they take the place of the first user message (the Mac's ArenaStore.detail, lines 141 to 149); the saved-results path reads the same two keys from the raw record. Attempts read before keep the wrong text until they are read again, so Past should read the entered challenges once more after this (the Mac does that with a number in its shelf file).

New port files: 

Changed port files: electron/swan/arena-page.js, client/src/app/swan/contracts/arena-types.ts, client/src/app/swan/core/attempt-detail.ts, client/src/app/swan/past/past-attempts.store.ts

Cannot be the same: 

## Piece dossier-14: All Worlds of a challenge side by side

State in the port: lacks it. Size: small. Needs: What the Arena says about each marker (core/world-markers.ts); the new list of the first piece for the row; the table menu of the marker grid piece

On the Mac: Above the worlds of a challenge that has several, "All worlds" shows one row per world: scenarios, people, organisations, usernames, channels and posts as sums such as "5 x 7" (five of them in seven forms), whom you can set, the total, and whether all scenarios have the same markers. A click on a world opens its page, Copy as Table gives the table, and in a narrow pane it becomes a list. Worlds not read yet are named under it.

Mac files: MAC/Sources/SwanSinger/WorldsTable.swift, MAC/Sources/SwanCore/WorldMarkers.swift

Seen in the port: No such row in dossier/world-list.component.ts and no comparison file under client/src/app/swan/dossier.

Building notes: New dossier/worlds-table.component.ts after WorldsTable.swift, fed by MarkerComparison from core/world-markers.ts: the grid with the foot line "5 x 7 is five of them in seven forms each, such as ...", the list variant for narrow panes, the header "{challenge}, all worlds" with the table menu. dossier.screen.ts shows it when the picked id begins with "all worlds of " and the challenge has more than one world with markers.

New port files: client/src/app/swan/dossier/worlds-table.component.ts

Changed port files: client/src/app/swan/dossier/dossier.screen.ts, client/src/app/swan/dossier/world-list.component.ts

Cannot be the same: 

## Piece dossier-15: Which markers a text uses, and which its scenario does not have

State in the port: has part of it. Size: small. Needs: What the Arena says about each marker. The Library part needs the Submissions workbench (another area).

On the Mac: The Mac can say of any text or submission which of the scenario's markers it uses and how often, and which things in double braces the scenario does not have, with the real marker that was probably meant. A text brought to a scenario from elsewhere gets a note such as "WB1S2 does not have {{x}} (perhaps {{y}}), so that stays in the text as it is." A submission in the Library says how many of its scenario's markers it uses, and the list can be narrowed to one marker. Markers that a rule of the form names although the list lacks them are not called wrong.

Mac files: MAC/Sources/SwanCore/MarkerUse.swift, MAC/Sources/SwanSinger/ArenaReturns.swift, MAC/Sources/SwanSinger/LibraryModel.swift, MAC/Sources/SwanSinger/SubmissionDetail.swift

Seen in the port: core/marker-check.ts has MarkerCheck.look(text, allowed) with said and mends, used by core/form-problems.ts for the form. Nothing counts used markers, nothing says what a text brought from elsewhere lacks (arena/tab-returns.ts, library/put-in-form.component.ts), and the port has no list of submissions in the Library to narrow down.

Building notes: New core/marker-use.ts after MarkerUse.swift: used (marker and count, in order), wrong (wrote, meant) from MarkerCheck, all(in text), ruled(by rules, beyond markers), missing(at code), and ruledMarkers of a scenario from the hints and messages of its fields. MarkerCheck has to give the wrong ones as pairs; its mends already are. Then set the note where a text arrives at a scenario: arena/tab-returns.ts (use again, put back) and the Library's put-in-form. The count per submission and the narrowing by marker wait for the Library's Submissions workbench, which is another area.

New port files: client/src/app/swan/core/marker-use.ts

Changed port files: client/src/app/swan/core/marker-check.ts, client/src/app/swan/arena/tab-returns.ts, client/src/app/swan/library/put-in-form.component.ts

Cannot be the same: The Mac notes the markers of every submission in workbench.db; without that database the Library part has no place yet.

## Piece dossier-16: Your own model gets markers, not names

State in the port: has part of it. Size: small. Needs: What is known about each marker (names, sheet text, sheets store)

On the Mac: Ask My Model on a world's page now gives the model the briefs with people only by their markers and everything else with its marker behind the name, and asks it to call everybody by their marker with the role beside it. The finished summary is shown with markers behind any names it still has. In Chat, the brief that goes to your own model comes with how many markers there are, who each is and what is known about it.

Mac files: MAC/Sources/SwanCore/Dossier.swift, MAC/Sources/SwanCore/Fillings.swift, MAC/Sources/SwanSinger/ArenaContext.swift, MAC/Sources/SwanSinger/DossierView.swift

Seen in the port: dossier/world-request.ts has the request of the cut: no paragraph about markers, and the briefs go out as they stand. dossier/dossier.store.ts summarize() passes nothing seen. arena/tab-context.ts gives the brief through core/brief-text.ts and core/form-help.ts with the plain list of markers.

Building notes: world-request.ts: add the Mac's second paragraph ("Words in double braces are markers ...") and run the briefs through names.forModel before the cut. dossier.store.ts: summarize takes the world's marker names from the sheets store. world-page.component.ts: show the summary through names.pieces once writing has ended. For Chat: a briefText(brief, sheet) after Fillings.swift line 262, which is names.explained(brief) plus sheet.text(), used by arena/tab-context.ts when the sheet is there.

New port files: 

Changed port files: client/src/app/swan/dossier/world-request.ts, client/src/app/swan/dossier/dossier.store.ts, client/src/app/swan/arena/tab-context.ts, client/src/app/swan/core/form-help.ts

Cannot be the same: 

## Shared files

electron/swan/arena-page.js
electron/swan/swan-bridge.cjs
electron/swan/ipc.cjs
electron/swan/preload.js
electron/swan/page-calls.cjs
electron/swan/documents.cjs
client/src/app/swan/contracts/arena-types.ts
client/src/app/swan/contracts/arena-calls.ts
client/src/app/swan/contracts/bridge.ts
client/src/app/swan/contracts/documents.ts
client/src/app/swan/contracts/services.ts
client/src/app/swan/contracts/routes.ts
client/src/app/swan/desk/tokens.ts
client/src/app/swan/shell/swan.providers.ts
client/src/app/swan/kit/emoji.ts
client/src/app/swan/kit/typing.ts
client/src/app/swan/dossier/worlds.ts
client/src/app/swan/dossier/dossier.store.ts
client/src/app/swan/dossier/dossier.screen.ts
client/src/app/swan/dossier/world-list.component.ts
client/src/app/swan/dossier/world-page.component.ts
client/src/app/swan/markers/marker.store.ts
client/src/app/swan/markers/marker-group.component.ts
client/src/app/swan/arena/arena-shared.ts
client/src/app/swan/arena/arena-tabs.store.ts
client/src/app/swan/arena/arena-tab.ts
client/src/app/swan/arena/arena-brief.component.ts
client/src/app/swan/arena/arena-write.component.ts
client/src/app/swan/arena/tab-returns.ts
client/src/app/swan/arena/tab-context.ts
client/src/app/swan/core/attempt-detail.ts
client/src/app/swan/core/form-problems.ts
client/src/app/swan/core/marker-check.ts
client/src/app/tools/marker-board.ts
mcp/catalog.cjs
electron/local-control.js
docs/swan-layout-contracts.md
CHANGELOG.md

## Open questions of the mapper

- The values seen in past attempts need the agent's steps of a run, which the port does not read at all (no steps action in electron/swan/arena-page.js, no store). Which area builds steps, and what stamp per attempt will it offer? Until then the pages can only say what the briefs say and what you can set.
- Where are the seen values kept? The Mac uses workbench.db; the port's plan rules out a database change and contract section 6 has six JSON documents. A seventh document is the simple way but is written whole; with thousands of attempts that may be too slow. The lead has to decide.
- The challenge shelf reads the list and any challenge's briefs through a tab that may show another challenge. Contract section 4, points 1 and 2, say every call names a tab and its challenge. An exception for GET-only reads has to be agreed and written into docs/swan-layout-contracts.md.
- Should the shelf read the list with a new challenges() in electron/swan/arena-page.js, as the Mac does, or through the standard layout's electron/arena-catalog.cjs, which already reads the same address? The catalog's rows drop the Arena's raw status, which the three groups need, and it may open a tab of its own.
- client/src/app/tools/marker-board.ts is shared with the standard layout's Marker Board page. I propose a new swan/core/marker-board.ts and no change to the shared file. If the standard page should get the better name reading too, that is a change to the standard layout, which the plan rules out.
- spread is a tool for assistants. The Swan layout offers assistants nothing by contract, so it can only go into MrGoose's own MCP on top of arena_write, where it writes and never launches. Is that what is wanted, given that on the Mac the same assistant also sends?
- The Mac's Dossier page has an Explore menu and cards "Found in its world" from looking around in a world. MrGoose has its own env_open, env_read and env_save with notes per scenario. Whether the Dossier page here shows those notes is for whoever owns that area.
- The Mac's later change to short codes for scenarios with word keys (29 Dec, codeOf and scenarioName in its arena-page.js) changes the ids and names of scenarios that dossier.json keeps. Whoever ports it has to say how kept worlds and scenes are matched afterwards.
- Sealed challenges (the Mac's sealed shelf of 28 Dec) leave items out of the Dossier's list for assistants. Nothing of the port's Dossier reaches an assistant, so I left it out; confirm.
- Tests are not in the port's repository. The Mac has tests to port as specs for this area: ChallengeListTests, DossierTests, MarkerBoardTests, MarkerCountTests, MarkerSheetTests, MarkerValueTests, WorldTests, ChallengeShelfTests and MarkerScreenTests. I read none of them and ran nothing.