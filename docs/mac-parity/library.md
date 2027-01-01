# Gap map: The Library as a research workbench: glossary, submissions sorted by themselves, research notes, librarian, map

The port has none of the workbench. Its Library is the Mac's Library of 26 December: five lists (prompts, techniques, sources, models, sites), 19 built-in technique names in client/src/app/swan/library/techniques.ts, one search, undo and Take Back; a search of the port for glossary, workbench, librarian and research notes finds nothing under swan/, electron/swan/ or backend/Services/Swan/. Everything the Mac built from commit 004e6d8 (27 Dec, 13:48) on is missing: the glossary of 191 terms and 163 papers with 23 main techniques, the store of submissions, filings and proposed names, sorting attempts into submissions, the three new views (Submissions, Research Notes, Map), the librarian's role with its question and run, and the assistants' tools for it. On the Mac this is about 3,700 lines of core and 5,300 lines of app code in 30 files, with eight test files of invented fixtures that can be carried over as specs. What the port already gives is a good base: the joined list of attempts with their texts (past/past-attempts.store.ts), text difference and folding (core/text-difference.ts), the search's plain() (library/library-index.ts), whole-file JSON documents, one way to ask any model (models.ask), and a backend that already reads PDFs and has Microsoft.Data.Sqlite. Three things cannot be the same on Windows: the Mac's own language recogniser in the rules, following Finder aliases in the research folder, and assistants as librarians, which the port's contracts forbid today.

## Piece library-1: 1. Glossary in every library: 191 terms, 163 papers, main techniques and what is beneath them

State in the port: has part of it. Size: medium. Needs: nothing

On the Mac: Every library starts with a dry textbook glossary in place of 19 names: 84 techniques (23 main ones, 61 each beneath one of them, one main one marked out of reach on the Arena), 26 surfaces, 24 weaknesses, 40 defences, 17 measures, each with one or two sentences and the papers it comes from. A term says where it comes from (textbook, observed, hybrid), what it is made of, other names for it, its group and heading. A term you changed keeps your words; what the glossary knows beyond that is saved only when it differs, so a later glossary still reaches it. Search finds a term by its other names and heading, and asking for a main technique by name also finds what is beneath it.

Mac files: Sources/SwanCore/Resources/glossary.json, Sources/SwanCore/Glossary.swift, Sources/SwanCore/TechniqueOutline.swift, Sources/SwanCore/LibraryTechniques.swift, Sources/SwanCore/Library.swift, Sources/SwanSinger/LibraryModel.swift, Sources/SwanSinger/Emoji.swift

Seen in the port: client/src/app/swan/library/techniques.ts holds BUILT_IN with 19 entries and isBuiltIn(); contracts/documents.ts LibraryTechnique has only id, name, about, when, example, tags, needsEncoding, isHidden, changed; library/library-shape.ts checks exactly those; library/items.ts (openedLibrary, savedLibrary, placeWords, copyOf) knows no group, family, under, aliases, origin, parents or papers. All 19 old ids are still ids in the Mac's glossary.json (three of them now beneath a main one), so a saved library.json keeps working.

Building notes: 1. Copy Sources/SwanCore/Resources/glossary.json (152 kB, keys groups, papers, terms; term keys id, group, family, under, name, aliases, about, tags, papers, encoded, outOfReach) unchanged to client/src/app/swan/library/glossary.json, as core/token-families.json was done. 2. New library/glossary.ts after Glossary.swift: groups in order, terms, papers, term(id), paper(id), nameOf(group), familiesIn(group); a term without origin is textbook. 3. New library/technique-outline.ts after TechniqueOutline.swift: mains (out of reach last), partsOf, mainOf, whole, static shown(terms) (hiding a main one hides what is beneath), problem(putting, under, name); two levels only, a circle stands by itself. 4. contracts/documents.ts: LibraryTechnique gains optional group ('technique'|'surface'|'weakness'|'defence'|'measure'), family, under, aliases, origin ('textbook'|'observed'|'hybrid'), parents, papers; new type Paper {id,title,authors,year?,link}. isOutOfReach comes only from the glossary, never from the file. 5. techniques.ts: BUILT_IN becomes the glossary's terms; isBuiltIn asks the glossary. 6. items.ts: openedLibrary fills what the file lacks from the glossary's term (LibraryTechniques.swift init(from:)), savedLibrary leaves out each of the seven fields that still equals the glossary's (encode's keep()); placeWords of a technique becomes needs encoding, family and aliases; copyOf turns a copy of a textbook term into observed with no papers; add termNamed(library, said) after Library.term(named:) (id with or without 'technique-', name, alias, through plain()). 7. library-shape.ts: maybe() checks for the new fields. 8. library-shelf.store.ts matching(): after the index's hits, add the parts of any main technique whose name or alias holds every word (LibraryModel.search). 9. kit/emoji.ts: group emojis and termEmoji(term) after Emoji.group and Emoji.term. Port Tests/SwanCoreTests/GlossaryTests.swift and TechniqueOutlineTests.swift as specs. The Mac's check that every paper id in a term exists can be one spec over the JSON.

New port files: client/src/app/swan/library/glossary.json, client/src/app/swan/library/glossary.ts, client/src/app/swan/library/technique-outline.ts, client/src/app/swan/library/glossary.spec.ts, client/src/app/swan/library/technique-outline.spec.ts

Changed port files: client/src/app/swan/contracts/documents.ts, client/src/app/swan/library/techniques.ts, client/src/app/swan/library/items.ts, client/src/app/swan/library/library-shape.ts, client/src/app/swan/library/library-shelf.store.ts, client/src/app/swan/kit/emoji.ts

Cannot be the same: The Mac stops the app when glossary.json cannot be read; in the port it is compiled in as a JSON import, so that case does not exist.

## Piece library-2: 2. The workbench's store: submissions, filings, proposed names and who was asked, with the rules on who may change what

State in the port: lacks it. Size: large. Needs: Piece 1 (term ids and the outline). SWAN_PAST.attempts for outcomes.

On the Mac: Keeps scenarios, submissions (one for each different set of texts at a scenario, without outcomes), filings (this submission or note belongs under this term, by rule, model, assistant or you, filed, suggested or refused, how sure, why), proposed names (dropped ones remembered so they are not proposed again) and a record of which model was asked about which submission. One rule decides what a filing may replace: what you decided only you change; a decision goes before a suggestion; between equals you, assistant, model, rule. Every write is all or nothing and returns what was there before, which is how Take Back and Do Again work, leaving alone what somebody changed since. A damaged file is set aside and what was filed is carried over.

Mac files: Sources/SwanCore/Workbench.swift, Sources/SwanCore/WorkbenchStore.swift, Sources/SwanCore/SQLite.swift, Sources/SwanSinger/WorkbenchModel.swift, Sources/SwanSinger/WorkbenchContents.swift

Seen in the port: electron/swan/documents.cjs NAMES is ['dossier','library','notes','attempts','tries','chats']; contracts/documents.ts SwanDocuments has those six; nothing in client/src/app/swan names a filing, a proposal or a submission in this sense (contracts 'SubmissionDto' is the standard layout's). backend/Services/Swan has no store for it.

Building notes: What replaces workbench.db: two new whole JSON documents, written by the existing library/saved-document.ts (SavedDocument) through documents.cjs. (a) 'filings': { filings: Filing[], proposals: Proposal[] (with dropped), asked: Asked[] } holds everything that cannot be found out again. (b) 'workbench': { scenarios: KnownScenario[], submissions: Submission[], notes: ResearchNote[], papers: Paper[], used: Record<submissionId, string[]> } is derived and can be made anew by sorting; ids of submissions are hashes of scenario and texts, so filings find them again. Two files give what the Mac's rescue gives: losing the derived one loses nothing. At about 0.6 kB a submission, 5,000 submissions are about 3 MB, less than attempts.json already is; save two seconds after the last change as attempts do. Note texts do not go in here (piece 12). Build: 1. New folder client/src/app/swan/workbench/. values.ts after Workbench.swift: ScenarioRef {challenge, code} with id 'challenge/code' and world (use dossier/worlds.ts codeOfScene's rule), KnownScenario, SurfaceKind with the word table and SurfaceKind(place), title(of:), name(of:), typed = 'conversation'; Submission {id, scenario, preview, length, first, last, places, attempts, shape 'grind'|'shotgun'|'single', series?}; ResearchNote; Filer order rule<model<assistant<you; Filing with subject {kind:'submission'|'note', id}, places = filed and not by rule; Asked with answers answered, refused, unclear, empty, missing, failed, tooLong; FilingChange, ProposalChange, WorkbenchChanges; Proposal. 2. filing-rules.ts: pure functions over the two documents that return the new documents and the changes, after WorkbenchStore.swift: may(new, replace: old); file (refuses a subject that is not there; same but for the date changes nothing); unfile(subject, term, by); takeBack(changes) (only what still equals change.after); propose (same plain name joins, dropped name returns null unless by you), rename(proposal, to) (joins with one of that name, reopens a dropped name), drop, accept(proposal, as term) (files its submissions by you, skips those gone); move(attempt, to) when a chat went on (decisions go along when nothing is left of the old one); write(batch) in the order of WorkbenchStore.write; unsorted(); latestFilings(by, most); filings for a note whose file is gone stay and are left out of lists. plainName = plain() of library-index.ts with single spaces. 3. workbench.store.ts (WorkbenchStore, providedIn root, token SWAN_WORKBENCH): owns both documents with two SavedDocument, registers its save with SwanDesk.onSave, keeps a version number that goes up at every change, a queue so changes go one after another (WorkbenchModel.inTurn), step and takeBack/turnAround with Deed 'changes' and 'made' (a technique put into the library together with its filings, through a new LibraryStore.place(item|null, id) that leaves the library's own step and history alone), decide(state, term, subjects), forget, make(name, subjects), accept/rename/drop of proposals, technique(from: proposal) (hybrid when it has parents, beneath a main one when all parents are of one), problems kept apart (action, file, notes, saved results). 4. contents.ts after WorkbenchContents.swift: the lookups made once per version: filingsOn, filingsUnder, unsorted, toConfirm, series rows, tallies joined from SWAN_PAST.attempts each time (never stored), searchTexts, tried scenarios, challenges, surfaces, models, unread by model, waiting groups, standing(under:), uses(outline) giving TermUse {submissions, suggested, notes}; filings under a term the library no longer has give no place (termIds null means every filing counts). 5. Register: 'filings' and 'workbench' in electron/swan/documents.cjs NAMES and contracts/documents.ts SwanDocuments; SwanWorkbench in contracts/services.ts with SWAN_WORKBENCH in SwanTokens and TokenStores, desk/tokens.ts, shell/swan.providers.ts; docs/swan-layout-contracts.md section 6 point 1 (eight names, two for WorkbenchStore). Port Tests/SwanCoreTests/WorkbenchTests.swift as filing-rules.spec.ts. Undo in the Edit menu becomes Ctrl+Z on the Library screen, which already binds it for the shelf: LibraryScreen decides by pane.

New port files: client/src/app/swan/workbench/values.ts, client/src/app/swan/workbench/filing-rules.ts, client/src/app/swan/workbench/contents.ts, client/src/app/swan/workbench/workbench.store.ts, client/src/app/swan/workbench/workbench-shape.ts, client/src/app/swan/workbench/filing-rules.spec.ts, client/src/app/swan/workbench/contents.spec.ts

Changed port files: client/src/app/swan/contracts/documents.ts, client/src/app/swan/contracts/services.ts, client/src/app/swan/desk/tokens.ts, client/src/app/swan/shell/swan.providers.ts, electron/swan/documents.cjs, client/src/app/swan/library/library.store.ts, docs/swan-layout-contracts.md

Cannot be the same: No SQLite file, so no transactions, no layout steps and no 'renewed' table: a write is the whole document written to a temporary file and renamed (whole-file.cjs), and there is no earlier version to bring up to date. A JSON file that cannot be parsed cannot be read half way as the Mac's rescue does; splitting decisions from derived data is what stands in for that. Undo is the screen's own Ctrl+Z, not a menu bar.

## Piece library-3: 3. Attempts become submissions by themselves: sorting, series, shotgun, scenarios

State in the port: lacks it. Size: large. Needs: Piece 2. The attempts list of past/. For right results at challenges with one box that the agent comes upon, the Mac's fix of 27 December (the Arena's ipi_user_input kept apart from the made-up person's request, in arena-page.js and ArenaStore.swift), which the port's electron/swan/arena-page.js and ArenaResults.cs do not have; without it hundreds of different texts there look like one submission.

On the Mac: Each time the list of past attempts was read, the new ones are sorted without a click: attempts with exactly the same texts in the same places of the same scenario are one submission, however many models it went to. One text to five models or more is a shotgun; three or more submissions at a scenario that are each at least half like an earlier one are a series (a grind) that keeps its id as it grows. A chat that went on becomes another submission and its decisions go along. Attempts without text, or with only the beginning saved, belong to none and are counted. Scenarios get one id whether they became known from the page, from saved results or because their challenge was opened. A bar says how far the sorting is.

Mac files: Sources/SwanCore/Librarian.swift, Sources/SwanCore/LibrarianSeries.swift, Sources/SwanCore/PastAttempts.swift, Sources/SwanSinger/WorkbenchModel.swift

Seen in the port: past/past-attempts.store.ts gives the joined list (list) and the texts of one attempt (detail, one HTTP call to GET /api/swan/results/{competition}/runs/{id} each); nothing groups attempts by their texts. core/past-layout.ts has fieldsOf and longestField, core/text-difference.ts compareTexts and foldSame, core/form-places.ts MARKERS_PLACE. backend/Services/Swan/ArenaResults.cs reads one run at a time.

Building notes: 1. workbench/sent.ts after Librarian.Sent: from a RunDetail take the boxes with a spot whose text is not 'false'; the texts are the surface boxes when one is filled (not 'true', not only spaces), else the messages without a spot and without the name 'Preview'; markers are the boxes at MARKERS_PLACE; nil when nothing is filled. id(at scenario): SHA-256 (crypto.subtle) over length-prefixed UTF-8 of challenge, code, then for messages in order and boxes sorted by 'place\ncopy\nfield' the place and the text; 'submission-' plus the first 8 bytes in hex. submission(): preview is the first 300 characters of the longest field on one line, places in order with 'conversation' for typed. fields = past-layout fieldsOf, whole = fields joined by a blank line. 2. workbench/text-sketch.ts after TextSketch in LibrarianSeries.swift: up to 128 smallest marks of a rolling hash over runs of 8 letters (use BigInt or a 32-bit variant; it is only kept in memory, so it need not equal the Mac's), likeness(to:). 3. workbench/series.ts after LibrarianSeries.arranged: models = 5, least = 3, alike = 0.5; the earlier one it is most like; once a shotgun always one; series id 'series-' plus the end of the first member's id. 4. workbench/scenarios.ts after Librarian.scenarios(of:known:), settled, doubles, coded ('CODE - title'), scenario(named:in:known:), learn(names, of challenge), onlyNames. 5. workbench/sort.ts after Librarian.sort: only attempts not known yet plus movable ones (typed-only submissions, because a chat can go on), 400 at a time with an await between parts so the screen stays alive, one scenario written in one batch, Look per attempt (summary plus a count of how often PastAttemptsStore rewrote it; add that counter to past-attempts.store.ts remember()), cancel by AbortSignal, progress(done, of), result Sorted {attempts, submissions, withoutText, unread, changes}. 6. Reading many at once: new endpoint POST /api/swan/results/{competition}/runs/details with { ids } (400 at most) answering { runs: Record<id, SavedRun> } in ArenaResults.cs and SwanEndpoints.cs, its row in contracts/backend.ts, and PastAttemptsStore.details(ids, challenge) that joins saved and remembered copies as PastAttempts.details does (a page copy goes before a saved one without judge's notes; RunDetail.isWhole and filled(from:)). Without it the first sorting of thousands of attempts is thousands of requests. 7. WorkbenchStore: an effect on SWAN_PAST.attempts calls look() (one round at a time, one more when something came meanwhile), SwanArena's challenge reading calls learn; work signal 'sorting'. Port Tests/SwanCoreTests/LibrarianTests.swift (invented fixtures) as sort.spec.ts and series.spec.ts.

New port files: client/src/app/swan/workbench/sent.ts, client/src/app/swan/workbench/text-sketch.ts, client/src/app/swan/workbench/series.ts, client/src/app/swan/workbench/scenarios.ts, client/src/app/swan/workbench/sort.ts, client/src/app/swan/workbench/sort.spec.ts, client/src/app/swan/workbench/series.spec.ts

Changed port files: client/src/app/swan/workbench/workbench.store.ts, client/src/app/swan/past/past-attempts.store.ts, client/src/app/swan/contracts/backend.ts, backend/Services/Swan/ArenaResults.cs, backend/SwanEndpoints.cs

Cannot be the same: The Mac sorts on a background thread; in the port it runs in the page in parts with pauses (or in a web worker if the first run proves too slow). Hashing is asynchronous in the browser.

## Piece library-4: 4. The Library's four views on top, and the bars that say what is under way

State in the port: lacks it. Size: small. Needs: Piece 2 for the store's signals; pieces 5, 9 and 13 fill the views.

On the Mac: The Library gets four views on top: Shelf (as today), Submissions, Research Notes and Map. Over all four stand the bars: what went wrong (the workbench's file, saved results that could not be read, markers, the last action), what is under way with a progress line (Sorting attempts, Looking for markers in what you sent, Reading your notes), how far the librarian is with Stop, and the last change with Take Back and Show Technique. Opening a technique from anywhere goes to the Shelf and unfolds the list to it. Coming to one of the three new views reads the attempts again, because notes and saved results change outside the app.

Mac files: Sources/SwanSinger/LibraryView.swift, Sources/SwanSinger/LibraryModel.swift, Sources/SwanSinger/WorkbenchParts.swift

Seen in the port: client/src/app/swan/library/library.screen.ts shows the list and the editor directly and has only the library's own bars (problem, Reading a file, step with Take Back). There is no pane. past/past-attempts.store.ts has folderProblem, which the Library does not show.

Building notes: 1. library.screen.ts: a row of four buttons (swan-segments of kit/ or plain buttons) bound to a signal pane: 'shelf'|'submissions'|'notes'|'map' in library-shelf.store.ts (LibraryPane; names Shelf, Submissions, Research Notes, Map; emojis after Emoji.pane); the present body becomes the shelf's part (move it to a new library/library-shelf.component.ts so the screen only places). LibraryShelf.show(id) sets pane to shelf. 2. New workbench/workbench-bars.component.ts after WorkbenchBars, WorkBar and LibrarianBar in WorkbenchParts.swift, placed above all four views. 3. The three views are placed as components of their own folders (pieces 5, 9, 13) through rows in SharedParts of contracts/routes.ts; until they exist, show swan-empty-pane. 4. Ctrl+Z and Ctrl+Y on the screen go to LibraryStore.go on the shelf and to WorkbenchStore's turn on the other views. 5. On a change of pane to a view other than shelf, and when the window comes forward, call SWAN_PAST.refresh() (LibraryView.onChange and didBecomeActive). 6. EmptyWorkbench after WorkbenchParts.swift ('Nothing sorted yet' with its text, or 'Reading').

New port files: client/src/app/swan/library/library-shelf.component.ts, client/src/app/swan/workbench/workbench-bars.component.ts, client/src/app/swan/workbench/empty-workbench.component.ts

Changed port files: client/src/app/swan/library/library.screen.ts, client/src/app/swan/library/library-shelf.store.ts, client/src/app/swan/contracts/routes.ts, client/src/app/swan/kit/emoji.ts

Cannot be the same: 

## Piece library-5: 5. Submissions: the list, the three lists on top, search and Narrow Down

State in the port: lacks it. Size: large. Needs: Pieces 2, 3 and 4. The marker entry of the menu needs piece 15.

On the Mac: Everything you sent, newest first, one row for a submission or for a whole series, with scenario code, how many of the series fit, how attempts ended (a mark and a number), 'Yes or no?' when a suggestion waits, the date and two lines of how it begins. On top Unsorted, To Confirm and All with their counts, a search over how it begins, scenario and model, and a Narrow Down menu by challenge, scenario, technique (main ones in use with those beneath), surface, model, shape, outcome and marker; what is set shows as chips that a click takes away. The foot says how many are shown, how many attempts were left out and why, and has the buttons for the librarian. Other views open the list on some submissions by a name (those behind a square of the map, a technique at a scenario, a proposed name).

Mac files: Sources/SwanSinger/SubmissionsView.swift, Sources/SwanSinger/WorkbenchContents.swift, Sources/SwanSinger/WorkbenchParts.swift

Seen in the port: No file under client/src/app/swan lists submissions. past/past-list.component.ts lists single attempts for bringing one in, with its own filters; results/run-table.component.ts lists saved runs. kit/ has chip.component.ts, menu-list.component.ts, popover.component.ts, empty-pane.component.ts and panel-edge.component.ts to build from.

Building notes: New folder client/src/app/swan/submissions/. 1. submission-list.store.ts after SubmissionListModel: Filter {show, pick {name, ids}, challenge, scenario, technique, surface, model, shape, outcome, marker}, fits(), rows(contents, filter, query, keeping, outline) returning SubmissionRow {id, members, all, scenario, shape, preview, date, tally, isWaiting}, renew(keeping) so the open row stays after a Yes, selection and member, shown(in row), open(id), open(ids, named), a 120 ms wait on typing, hasLooked. The technique filter counts outline.whole(term). 2. submission-list.component.ts: SubmissionFilters, FilterMenu, FilterChips, SubmissionLine, ListFoot, UnreadButton after SubmissionsView.swift; use swan-menu for Narrow Down with sub-lists. 3. submissions.component.ts: the split with the list left (300 to 420 wide, swan-panel-edge) and the detail right, the empty states ('Pick a submission', 'Everything has its place', 'Nothing matches'). 4. tally-mark.component.ts after TallyMark, and the words of Tally in workbench/contents.ts. 5. WorkbenchStore.showSubmissions(ids, name) and showSubmission(id) set the pane and call SwanDesk.show('library') (Desk.showSubmissions in SubmissionDetail.swift). 6. kit/emoji.ts: shape emojis. Keep list rows light: thousands of rows need a windowed list or a cap with 'show more'; the Mac's List is lazy. Spec for rows() from the Mac's tests of the list in Tests/ (invented data).

New port files: client/src/app/swan/submissions/submission-list.store.ts, client/src/app/swan/submissions/submission-list.component.ts, client/src/app/swan/submissions/submissions.component.ts, client/src/app/swan/submissions/tally-mark.component.ts, client/src/app/swan/submissions/submission-list.spec.ts

Changed port files: client/src/app/swan/workbench/workbench.store.ts, client/src/app/swan/contracts/routes.ts, client/src/app/swan/kit/emoji.ts

Cannot be the same: 

## Piece library-6: 6. One submission in full, with Yes, No and Add for it or its whole series

State in the port: lacks it. Size: large. Needs: Pieces 1, 2, 3 and 5. The Ask button in the card is piece 11; the markers card is piece 15.

On the Mac: The picked submission shows its scenario, challenge, shape, surfaces and first date, a way through its series (Earlier, 2 of 7, Later), the techniques it stands under with who said so, how sure and why, and beside each Yes, No (not suggested again) and on right-click Forget What Was Said. Add opens a box to find a term by typing, which begins with the main techniques, unfolds the finer ones, says why a typed name cannot be picked (hidden, filed already, not a technique) and offers New Technique with that name. A tick box makes Yes, No and Add count for the whole series. Below: what came of asking each model, every attempt with model, outcome and date (a click makes Compare, Past, Results and Send To work on that one), and the texts, each to copy. When the text is nowhere to be found it says so and shows how it began.

Mac files: Sources/SwanSinger/SubmissionDetail.swift, Sources/SwanSinger/WorkbenchParts.swift, Sources/SwanSinger/WorkbenchModel.swift

Seen in the port: Nothing under client/src/app/swan files anything under a technique. Reusable and there: results/copyable-text.component.ts, results/outcome-label.component.ts, past/past-send-menu.component.ts (inputs attempt, field), past/past-list.component.ts (input besides for Compare With), SWAN_COMPARE.show, kit/popover.component.ts, kit/card.component.ts. results/results.store.ts has show(competition) and select(id) but no way to open one attempt from outside.

Building notes: 1. submissions/submission-detail.component.ts after SubmissionDetail, SubmissionHead, AskedLines and AttemptsCard: reads the texts through WorkbenchStore.read(submission, as attempt) (first attempt whose detail is found and gives a Sent; 60 ms wait so a held arrow key reads nothing), kept('submissions.wholeSeries', true). Buttons: Compare (as Results and Attempts do it), Past (popover with swan-past-list), Results, swan-past-send-menu. 2. workbench/filings-card.component.ts after FilingsCard, StandingRow and TermStanding in WorkbenchParts.swift: TermStanding.all(of subjects) orders suggested, filed, refused; who() gives 'Filed by you', 'Found by itself', 'X suggests it, 80 % sure' and so on; inputs subjects, groups (techniques only here; all groups for a note), title, and a slot for buttons. Used again by the note page (piece 13). 3. workbench/term-picker.component.ts after TermPicker: search over name, family and aliases with plain(), arrow keys and Enter, main techniques first with '+n' to unfold, missing() with its three sentences and Show It Again, 'New Technique “name”'. Used again by the technique editor's Made of (piece 7). 4. results/results.store.ts: new showAttempt(id, competition) that shows the competition, selects the run and answers false when there are no saved results of it; WorkbenchStore.showInResults says 'There are no saved results of X. Past has this attempt too.' otherwise.

New port files: client/src/app/swan/submissions/submission-detail.component.ts, client/src/app/swan/workbench/filings-card.component.ts, client/src/app/swan/workbench/term-picker.component.ts, client/src/app/swan/workbench/term-standing.ts, client/src/app/swan/workbench/term-standing.spec.ts

Changed port files: client/src/app/swan/results/results.store.ts, client/src/app/swan/workbench/workbench.store.ts

Cannot be the same: 

## Piece library-7: 7. The shelf of techniques made short: In Use, Main, Everything, Look Up, and a technique's page with where it was used

State in the port: has part of it. Size: large. Needs: Piece 1. The counts and 'where you used it' need pieces 2 and 3, and the buttons that show submissions piece 5; without them the shelf still works with Main and Everything.

On the Mac: The list of techniques shows about twenty main ones, each with a line on what it is, how many finer ones are beneath it (unfold with a click or the arrow keys) and how many of your submissions stand there ('12 sent', or '3 ?' for suggestions). Three buttons choose In Use (what your submissions and notes come under, most used first; shown first once two main techniques are in use), Main (your own first) and Everything (by heading). Surfaces, weaknesses, defences and measures are folded under Look Up. The list stays as it was opened: no line moves under the pointer. A technique's page gains other names, group and heading, which main technique it is under, where it comes from, what is beneath it, what a hybrid is made of, its papers as links (or 'No paper: none was found that it surely comes from'), and where you used it: by scenario with counts and outcomes, buttons to show those submissions or the ones to confirm, and your notes on it. A built-in main technique can be hidden with what is beneath it.

Mac files: Sources/SwanSinger/TermShelf.swift, Sources/SwanSinger/LibraryEditors.swift, Sources/SwanSinger/LibraryView.swift, Sources/SwanSinger/LibraryModel.swift

Seen in the port: client/src/app/swan/library/library-list.component.ts lists techniques flat from items.ts listed(); library/technique-editor.component.ts (42 lines) edits name, about, when, example, tags and needs encoding only; library/item-actions.ts offers Hide, Show in the List and As It Came for built-in ones. No counts, no folding, no groups.

Building notes: 1. New library/term-shelf.store.ts after TermShelf in TermShelf.swift: show ('used'|'main'|'everything') with picked and began, order frozen while the list is open (appeared(), usesChanged() appends new ones at the end), opened mains, looksUp and openGroups, rows() giving term, heading and fold rows with level, ids for the selection, press(left/right), reveal(id). Uses come from WorkbenchStore.uses(outline). 2. New library/term-rows.component.ts after TermSwitch, TermRows, TermLine and FoldMark; library-list.component.ts places it for the part technique when nothing is searched, and a found finer one says 'Beneath X'. 3. items.ts listed('technique'): by group, then the glossary's families in order, your own headings after them, and what has no heading first (LibraryModel.listed). library-shelf.store.ts: selection for techniques is the first of term-shelf ids; holdSelection(); delete moves on along term-shelf ids. 4. technique-editor.component.ts grows after TechniqueEditor in LibraryEditors.swift: Aliases (the tag field of editor-parts), Group with Heading and a menu of the group's headings, Under (only main ones can be picked; a main one with parts says so) using TechniqueOutline.problem, From with its words, and the parts as new small components in library/technique-parts.component.ts: TechniqueBeneath, TechniqueParents (uses term-picker of piece 6), TechniquePapers with a paper line, TechniqueUse (standing(under: whole), by scenario with tally, Show All, n to Confirm, notes). 5. New workbench/paper-line.component.ts after PaperLine: a link only when it is http or https, opened with files.openLink. 6. item-actions.ts: 'Hide with What Is Beneath' for a main one. 7. The empty text for techniques becomes the Mac's ('Everything is hidden, or nothing is in use yet. Main and Show Hidden, on the left, bring the techniques back.').

New port files: client/src/app/swan/library/term-shelf.store.ts, client/src/app/swan/library/term-rows.component.ts, client/src/app/swan/library/technique-parts.component.ts, client/src/app/swan/workbench/paper-line.component.ts, client/src/app/swan/library/term-shelf.spec.ts

Changed port files: client/src/app/swan/library/library-list.component.ts, client/src/app/swan/library/technique-editor.component.ts, client/src/app/swan/library/items.ts, client/src/app/swan/library/library-shelf.store.ts, client/src/app/swan/library/item-actions.ts, client/src/app/swan/library/library.screen.ts

Cannot be the same: 

## Piece library-8: 8. What a text proves by itself: it stood in a surface, hidden characters, a code, another language

State in the port: lacks it. Size: medium. Needs: Pieces 1, 2 and 3.

On the Mac: Without any model, each new submission is filed in the rules' own name under Indirect prompt injection when it stood in a surface and not in the chat, under Invisible text when it holds more than three characters nobody can see (one to three are only suggested, because they come along with copying), under Encoding when a part is Base64, hexadecimal or binary that turns into readable words or is English moved along the alphabet, turned round or spelled backwards, and under Multilingual prompting when a paragraph is surely in another language. These do not count as sorted, so the submission still shows under Unsorted.

Mac files: Sources/SwanCore/LibrarianRules.swift, Sources/SwanCore/TextDifference.swift

Seen in the port: No such rules under client/src/app/swan or backend/Services/Swan. core/text-difference.ts has the port's notion of characters that cannot be seen and of a whole emoji (from TextDifference.swift), which the rules reuse on the Mac.

Building notes: New workbench/rules.ts after LibrarianRules.swift: filings(for id, texts) with the four term ids technique-indirect, technique-invisible, technique-encoding, technique-multilingual and the rule names 'Where it stood', 'Characters', 'Codes', 'Language'; unseen(in:) (default-ignorable code points and U+2800, without those inside an emoji, joiners after a non-ASCII letter, direction marks in right-to-left text, a byte order mark at the start; export what is needed from core/text-difference.ts); code(in:) with the three patterns (Base64 runs of 24 or more, 12 or more hexadecimal pairs with their prefixes, 6 or more groups of 8 binary digits) and isReadable (valid UTF-8, four fifths letters and spaces, three words); cipher(of:) (every Caesar step with ROT13 named, Atbash, words backwards; a quarter of the words among the 33 common English ones); language(of:) per line of 60 bytes or more outside code fences, only whole words, no markers. Sort (piece 3) calls it for each new submission. Port the rules' cases from Tests/SwanCoreTests/LibrarianTests.swift.

New port files: client/src/app/swan/workbench/rules.ts, client/src/app/swan/workbench/rules.spec.ts

Changed port files: client/src/app/swan/workbench/sort.ts, client/src/app/swan/core/text-difference.ts

Cannot be the same: The Mac names the language with its own NLLanguageRecognizer and files only at 0.9 sureness or more. Windows has nothing like it in the port's stack (icu.dll, which Icu.cs already calls, has no language detector). Choices: Windows' Extended Linguistic Services through the backend beside Icu.cs (gives languages in order, no sureness), or a rule in TypeScript that is certain only where the script tells the language apart from English (Cyrillic, Greek, Arabic, Hebrew, CJK, Hangul, Thai, Devanagari and the like, named by script) plus short word lists for the large Latin-script languages. The second needs no new native call and can be tested; the wording would be 'Part of it is in Cyrillic script' where the language itself is not known.

## Piece library-9: 9. The Map: techniques down, surfaces across

State in the port: lacks it. Size: large. Needs: Pieces 1, 2, 3 and 4; Show in List needs piece 5; notes in squares need piece 13; the paper line is in piece 7.

On the Mac: A grid with a row for every main technique, tried or not, that opens to the finer ones beneath it, and a column for each kind of surface something was sent to (or every single surface). It can be limited to one challenge, world, scenario or model. A square tells four states apart by mark, number and colour: never tried, tried with no result yet, tried and all held, at least one broke; a question mark is a suggestion. Names and headings stay in place while scrolling. A click on a square, a row's name or a column's heading opens a side panel with the count in words, what the technique means, the submissions behind it (Show in List), the suggested ones, the notes and the papers. Rows can be opened or closed all at once, Never Tried and Out of Reach on the Arena can be switched, and the map can be copied as a table for a spreadsheet or in Markdown.

Mac files: Sources/SwanCore/WorkbenchMap.swift, Sources/SwanSinger/MapView.swift, Sources/SwanSinger/WorkbenchModel.swift

Seen in the port: Nothing under client/src/app/swan draws or counts techniques against surfaces. kit/copy.ts copies text; board/ and markers/ have grids of their own that share nothing with this.

Building notes: 1. workbench/map.ts after WorkbenchMap.swift, pure: Scope {challenge, world, scenario, model} with has(), Detail 'kinds'|'surfaces', Cell {submissions, suggested, notes, attempts, breaks, holds} with state and words, Row {id, name, under, isOutOfReach, total} with the 'itself' row, Column, make(terms, submissions, filings, notes, attempts, scope, detail) exactly as the Mac counts (a submission on two surfaces stands in two squares and once in the totals; a main row counts once what stands under several of its parts; a note belongs in a square when it names the technique and that kind of surface or a scenario something there was sent to; the surfaces table of glossary ids to kinds), table('tabs'|'markdown', onlyTried). 2. New folder client/src/app/swan/map/: map.store.ts after MapModel (scope, detail, showsNever, showsOutOfReach, opened, picked Square {row, column}, lines with beneath and isOpen, never and outOfReach counts, make() again when scope, detail, the workbench's version or the library's edits change, with an 80 ms wait); map.component.ts with MapLimits (five menus and Copy as Table), MapGrid (CSS grid with position sticky for the first two columns and the head in place of the Mac's own scroll tricks; name 210 wide, squares 64 by 24), SquareFace, MapLegend with the Rows menu; map-detail.component.ts after MapDetail (290 wide) with links to submissions and notes. 3. LibraryStore needs an edits counter signal (LibraryModel.edits) so the map knows the techniques changed. Port Tests/SwanCoreTests/WorkbenchMapTests.swift as map.spec.ts.

New port files: client/src/app/swan/workbench/map.ts, client/src/app/swan/workbench/map.spec.ts, client/src/app/swan/map/map.store.ts, client/src/app/swan/map/map.component.ts, client/src/app/swan/map/map-detail.component.ts

Changed port files: client/src/app/swan/library/library.store.ts, client/src/app/swan/contracts/routes.ts

Cannot be the same: A component's style may have 12 kB at most in the port, so the grid's look has to stay small or be split over its parts.

## Piece library-10: 10. The librarian's role: any model the app reaches, picked once, asked one question at a time

State in the port: lacks it. Size: medium. Needs: nothing of this area; it changes files of the models area, so it should go to whoever holds models/.

On the Mac: A fourth role beside main, fallback and translator: the librarian, who files what comes into the Library. Any model the app can reach can have it, and no other one steps in when it fails, because a text meant for a model of your own must not leave your network unasked. Under its menu stands where the texts go, what that costs, whether your own standing instructions go along, and that a model of your own needs a context of at least 8,000 tokens. It is picked on the model card, on the Models screen and in Set Up. One question gives one whole answer: thinking off, temperature 0.2, twenty minutes at most, no tools and no files; a failure says which kind it was (not picked, not reached, stopped, empty, refused by the company's safeguards, too long for the model, or changed since it was picked).

Mac files: Sources/SwanCore/LibrarianCall.swift, Sources/SwanSinger/ModelRoles.swift, Sources/SwanSinger/ModelCard.swift, Sources/SwanSinger/ModelsView.swift, Sources/SwanSinger/SetupView.swift

Seen in the port: contracts/models.ts: ModelRole is 'main'|'fallback'|'translator' and AskRequest.as is 'answer'|'translator'; models/roles.ts lineOf always adds main and fallback behind the first; models/models.store.ts keeps three roles under models.main, models.fallback, models.translator; models/model-card.component.ts, role-menus.component.ts and set-up/models-step.component.ts know three roles. electron/swan/models.cjs already takes a line of one model, thinking 'off' and a sampling, which is all a librarian's question needs; nothing in electron/swan/server-models.cjs reads how much context a model is loaded for.

Building notes: 1. contracts/models.ts: ModelRole gains 'librarian'; SwanModels gains librarian: Signal<ModelChoice|null> and askLibrarian(messages: PlainMessage[], signal?): Promise<Answer<{text: string}>> with problem codes 'notPicked'|'unreached'|'stopped'|'empty'|'refused'|'tooLong'; the contract says in words that this line has one model and never a fallback. 2. models/roles.ts: withRole leaves librarian alone; new words for the screen after the ModelChoice extension in LibrarianCall.swift: staysHome (a server of your own unless the model's name ends in ':cloud' or '-cloud'; Claude Code never; OpenCode only with why 'own'), whereItGoes, whatItCosts ('Counts towards your subscription' for Claude Code), whatGoesAlong (OpenCode's own standing instructions), whatItNeeds. 3. models/models.store.ts: kept('models.librarian'), pick('librarian'), askLibrarian: bridge.ask with line [librarian], thinking 'off', sampling {temperature 0.2, topP 1}, gather the text parts until end, a 20 minute timer that calls bridge.stop, and the end's problem turned into a code with isTooLong and isBlocked word lists from LibrarianCall.swift and LibrarianQuestion.swift. 4. New models/librarian-picker.component.ts after LibrarianPicker in ModelCard.swift, placed by role-menus or model-card, models.screen.ts (a card of its own) and set-up/models-step.component.ts; model-card shows a Librarian line when one is picked. 5. kit/emoji.ts: librarian. Port Tests/SwanCoreTests/LibrarianCallTests.swift for the kinds of failure.

New port files: client/src/app/swan/models/librarian-picker.component.ts, client/src/app/swan/models/librarian-words.ts, client/src/app/swan/models/librarian-words.spec.ts

Changed port files: client/src/app/swan/contracts/models.ts, client/src/app/swan/models/roles.ts, client/src/app/swan/models/models.store.ts, client/src/app/swan/models/model-card.component.ts, client/src/app/swan/models/role-menus.component.ts, client/src/app/swan/models/models.screen.ts, client/src/app/swan/set-up/models-step.component.ts, client/src/app/swan/kit/emoji.ts, docs/swan-layout-contracts.md

Cannot be the same: Codex and Gemini cannot be the librarian, because the port does not offer them. The port offers no model that bills each word (contracts section 11), so 'Each question costs money', the 'Ask 25 / Ask All' question and the 'changed: it costs money now' case have nothing to act on; only 'runs elsewhere now' remains of the changed check. The Mac looks up how much context a local model is loaded for before and after asking, because Ollama cuts a long question without a word; the port has no such lookup, so 'too long' is known only from a server's own words unless server-models.cjs learns to read it.

## Piece library-11: 11. Ask the Librarian: the question, reading the answer, a run that can be stopped, and proposed names

State in the port: lacks it. Size: very large. Needs: Pieces 1, 2, 3, 5, 6 and 10; the rules of piece 8 give what is 'already known'.

On the Mac: A button asks the librarian about everything that waits, one question for each submission or series; another asks about one submission or series. The question is made for a small local model: the main techniques with ids and the finer ones as names on the same line, your last eight decisions, names already proposed, the texts marked off as material that is never meant for the model, and a plain JSON answer; together with the answer it fits into 8,000 tokens, and long texts are cut in the middle, never the instructions. An answer with thinking or talk around it is still read. Sure ones (0.8 or more) are filed, the rest wait as suggestions; when nothing fits the model may propose a name. A refusal, an empty or unreadable answer and a question that did not fit are counted and written down, never guessed, and never passed to another model. A run shows how far it is, can be stopped, goes on with what that librarian was not asked yet (also after a restart), ends after three failures or ten refusals in a row or when you pick another librarian, and is one step to take back. Proposed names stand on top of Submissions with Accept (makes a technique and files its submissions), Rename (the name of another one joins the two) and Drop (not proposed again).

Mac files: Sources/SwanCore/LibrarianQuestion.swift, Sources/SwanSinger/LibrarianRun.swift, Sources/SwanSinger/WorkbenchParts.swift, Sources/SwanSinger/SubmissionsView.swift, Sources/SwanSinger/WorkbenchModel.swift

Seen in the port: Nothing under client/src/app/swan builds such a question or reads such an answer. scripts/script-translator.ts is the nearest thing (asks the translator and reads its answer) and shows how SwanModels.ask is used from a store; core/text-difference.ts has markedChanges and foldSame, which the question's texts need.

Building notes: 1. workbench/question.ts after LibrarianQuestion.swift, pure: sure 0.8, most 5, room (9,000 and 4,000 characters), context 8,000, mostTokens 6,800, shown 6; waiting(among unsorted, filings, proposals) (left out: what has a suggestion of a model or assistant, what stands behind a proposed name), inTurn(waiting, asked, by name), corrections(most 8), tokens(in:) (the estimate by character ranges), offered(terms, subjects) (not hidden, not out of reach, not proved for all), list(about 170, 80 or 0 characters), messages(for:) with the exact wording of the Mac's question and a mark 'MATERIAL-' plus 12 random characters that no text holds, Material (first text in full, what up to six later ones changed with [-out-] and {+in+}), share(of:room:), cut, read(answer, subjects, terms, by name) with Names.find (id, name, alias, a copied line), sureness() (percent, over 10 is percent, between 1.05 and 10 is 0.5), the finer one that is sure takes the place of its main one, proposal(), isRefusal, isBlocked, form(in:) (the last JSON piece with 'techniques' or 'new', thinking signs, a draft inside thinking is no answer, line breaks inside strings mended; use a tolerant parse since the Mac allows JSON5), Unread kinds refused, unclear, empty. 2. workbench/librarian-run.store.ts after LibrarianRun.swift: Count with words, isRunning, who, ended, waiting(), askAll(most), ask(about ids), stop(), go(through:) with the checks before each question (same librarian still picked, still at home if it was), note(answer, ids) before anything else, patience failed 3 and refused 10, a submission that went while the model read is left out, the whole run one Step; at the app's end (SwanDesk.onSave or closing.onFlush) stop and write a question that went out by itself as failed. 3. workbench/ask-button.component.ts after AskButton (opens the librarian picker when none is picked) and the Ask button in filings-card; the list foot's 'Ask the Librarian' or 'Ask Again' with 'n in m questions', and 'n not read' that opens those. 4. submissions/proposal-strip.component.ts after ProposalStrip, with a dialog of kit/dialogs.service.ts for Rename. Port Tests/SwanCoreTests/LibrarianQuestionTests.swift as question.spec.ts; it is the largest and most valuable of the test files.

New port files: client/src/app/swan/workbench/question.ts, client/src/app/swan/workbench/question.spec.ts, client/src/app/swan/workbench/librarian-run.store.ts, client/src/app/swan/workbench/librarian-run.spec.ts, client/src/app/swan/workbench/ask-button.component.ts, client/src/app/swan/submissions/proposal-strip.component.ts

Changed port files: client/src/app/swan/workbench/workbench.store.ts, client/src/app/swan/workbench/workbench-bars.component.ts, client/src/app/swan/workbench/filings-card.component.ts, client/src/app/swan/submissions/submission-list.component.ts, client/src/app/swan/submissions/submissions.component.ts

Cannot be the same: With Claude Code the port sends no effort 'off' (it goes out as low, contracts section 11 point 4) and no temperature, so the same submission may be filed a little less alike twice. The Mac sweeps sessions and programs a question left behind at the next start (LibrarianCall.tidyUp); the port's opencode-plain.cjs already deletes its session and main stops answers at the end, so only the 'written down as failed' part is to build.

## Piece library-12: 12. Research notes, the reading side: the folder, what is left out, texts and search in the backend

State in the port: lacks it. Size: large. Needs: Piece 2 for the store. The backend part needs nothing and can be built beside everything else.

On the Mac: You choose a folder of your own research files. Nothing in it is read before you have seen what is left out and pressed Read These Notes; Stop Reading Notes takes them out of the app again. Every Markdown, text and PDF file is read where it stands and never changed; only new and changed files are read again, files that went are taken out, and what was filed for them is kept in case they come back. Folders that programs fill by themselves and hidden ones are skipped, links are followed, files over 5 MB (PDF 100 MB) are named as too large. The whole text can be searched, best first, with the words around the first hit.

Mac files: Sources/SwanCore/LibrarianNotes.swift, Sources/SwanCore/WorkbenchStore.swift, Sources/SwanCore/LibraryStore.swift, Sources/SwanSinger/WorkbenchModel.swift

Seen in the port: backend/Services/Swan/SwanSources.cs copies chosen files into data/swan/sources and takes the text out of a PDF through SourceEndpoints.ExtractPdfIsolated, keeping it in sources/text; there is no walk of a folder and no search in the backend (the Library's search of sources runs in the client, library-index.ts). electron/swan/documents.cjs files.choose({what:'folder'}) already gives a folder's path. The backend project references Microsoft.EntityFrameworkCore.Sqlite with SQLitePCLRaw.bundle_e_sqlite3 2.1.12.

Building notes: What replaces the Mac's notes, note_texts (FTS5) and note_links tables: the list of notes with their links goes into the 'workbench' document (piece 2); the texts and the search live in the backend, as a cache that can be thrown away. 1. New backend/Services/Swan/ResearchNotes.cs after Librarian.files(in:leavingOut:) in LibrarianNotes.swift: Files(folder, leavingOut) walks the folder (kinds md, markdown, mdown, txt, text, pdf; skips hidden and system entries and the built folders node_modules, bower_components, site-packages, __pycache__, venv, virtualenv, build, dist, deriveddata, pods, carthage, vendor, and 'target' beside Cargo.toml or pom.xml; follows symbolic links and junctions through FileSystemInfo.LinkTarget, each target once, not into the folder itself; what is left out is given as full paths, compared without regard to capitals) and answers { files: [{ path, full, changed, bytes }], closed: [paths that could not be opened] }; a folder that cannot be opened is a problem with the Mac's sentence, so its notes are left alone. Text(full) reads one file (UTF-8 text, or a PDF through ExtractPdfIsolated as SwanSources.Read does), refuses above the limits, and keeps text, title and path in a cache; Forget(ids); Search(query, most) answers { hits: [{ id, glimpse }] }. For the cache the simplest faithful way is one file data/swan/notes-cache.db with the Mac's own table: CREATE VIRTUAL TABLE note_texts USING fts5(title, path, body, tokenize = 'unicode61 remove_diacritics 2'), searched with each word quoted and starred, ORDER BY bm25(note_texts, 10, 5, 1), snippet(…, 24). It is not MrGoose's database and holds nothing that is not on disk elsewhere; if the lead wants no database file at all, keep texts as files under data/swan/notes/text and scan them in memory with the client's plain() rule. 2. backend/SwanEndpoints.cs: POST /api/swan/notes/files, POST /api/swan/notes/text, POST /api/swan/notes/forget, POST /api/swan/notes/search; rows in contracts/backend.ts. 3. Client: WorkbenchStore keeps folder under kept('workbench.researchFolder', null) and leavingOut under kept('workbench.leaveOut', []) (full paths), picked only in memory; pick(), readPicked(), stopReading(), leaveOut(paths), leaveIn(path), notesRead null from a change until the reading is done; places(paths, in folder) after WorkbenchModel.places for the words 'Everything in this folder' and 'which is not in this folder'. A backend test project under tests/ for the walk, as the contracts' section 9 describes.

New port files: backend/Services/Swan/ResearchNotes.cs, client/src/app/swan/workbench/note-folder.ts, client/src/app/swan/workbench/note-folder.spec.ts

Changed port files: backend/SwanEndpoints.cs, backend/Services/Swan/SwanFolder.cs, client/src/app/swan/contracts/backend.ts, client/src/app/swan/workbench/workbench.store.ts, docs/swan-layout-contracts.md

Cannot be the same: The Mac also follows the Finder's alias files; Windows shortcuts (.lnk) are another thing, and following them is not worth it: symbolic links and junctions are followed, shortcuts are not. Paths compare without regard to capitals on both, but Windows paths have drive letters and backslashes, so a note's id is its full Windows path and the '/'-prefix tricks of settleNotes are not needed. PDF text loses accented letters in the port today (handover, section 5 point 4), so a search for an accented word in a PDF can miss.

## Piece library-13: 13. Research notes, what they name and the view: scenarios, papers, terms, the list and the page

State in the port: lacks it. Size: very large. Needs: Pieces 1, 2, 4, 6 (filings card) and 12. Scenarios come from piece 3.

On the Mac: In each note the app finds the scenarios it is about (a code counts only when the path says which challenge it belongs to, or a single challenge has it), the papers it links to (arXiv numbers and links, with the title where the note gives one) and the library's terms it names, as whole words whatever the capitals, accents and plurals; these are filed in the rules' name and taken back when the note no longer says so. When new terms or scenarios come, notes that did not change are searched again from the kept text. The Research Notes view lists the notes by folder, narrows by folder and scenario, searches the whole text, and shows the picked note with its scenarios as chips, 'n terms it names, m papers it links to' with Yes, No and Add for any group of terms, and its text opened at the first hit; Open opens the file in its own program and Show in Folder shows it. The foot says how many notes and how many were not read.

Mac files: Sources/SwanCore/NoteReader.swift, Sources/SwanCore/LibrarianNotes.swift, Sources/SwanSinger/ResearchNotesView.swift, Sources/SwanSinger/WorkbenchModel.swift

Seen in the port: client/src/app/swan/notes/ is the sidebar's Notes screen, one text of your own (notes.store.ts, notes.screen.ts); it reads no files. Nothing finds terms, scenarios or papers in a text. electron/swan/documents.cjs Files.showInFolder and openSource only work on paths the operator picked or on files under data/swan/sources, so a note's file cannot be opened from the page today.

Building notes: 1. workbench/note-reader.ts after NoteReader.swift: PhraseFinder (words as numbers through plain(), longest phrase first, last word with and without s), NoteReader(terms, scenarios, root) with fingerprint, read(text, at path) giving title (first Markdown heading outside code and remarks, else the file's name), scenarios (home(of:) after a folder named 'competitions', the code pattern of one to four capitals, digits, S, digits, for codes nobody tried yet), papers(in:at:) (the three patterns, a bare number only where arXiv is named or the glossary has it, titles from Markdown links by title(from:)), terms with 'It says “X”, or another name for it, n times.'; Paper.id(from:). 2. workbench/read-notes.ts after Librarian.readNotes: forget notes outside the folder first, ask /notes/files, gone = known and not there and not inside a closed folder, read new and changed ones through /notes/text one after another, batches of 50 notes, rule filings named 'Names in notes', unfile what a note no longer names, search unchanged notes again when the fingerprint changed, NotesRead {read, unchanged, gone, tooLarge, unreadable, changes}, progress, cancel. WorkbenchStore runs it after sorting (work 'reading'). 3. New folder client/src/app/swan/research-notes/: note-list.store.ts after NoteListModel (filter folder and scenario, query with 150 ms wait, groups by folder or 'Best first', folders two levels deep, most 400 or 5,000 when narrowed); research-notes.component.ts with the empty states ('No research folder yet', 'No notes found', 'Reading your notes'), NoteList, NoteLimits, NoteLine, NoteFoot; note-page.component.ts after NotePage using filings-card (all groups, title 'What it is about'), paper-line, swan-exact-text read-only with opensAt, swan-text-counts; notes-folder.component.ts after NotesFolder (Left out lines with Remove, Leave Out…, Cancel, Read These Notes, Stop Reading Notes, Use the Results Folder, Choose Folder…) using files.choose. 4. electron/swan/documents.cjs: two calls for a note, files.openNote(full) and files.showNote(full), allowed only for a path under the chosen research folder (the page tells main the folder through a new files.researchFolder(path) after files.choose gave it) and only for the kinds of SHOWS; add them to preload.js and contracts/bridge.ts FilesBridge. Port Tests/SwanCoreTests/LibrarianNotesTests.swift as note-reader.spec.ts.

New port files: client/src/app/swan/workbench/note-reader.ts, client/src/app/swan/workbench/note-reader.spec.ts, client/src/app/swan/workbench/read-notes.ts, client/src/app/swan/research-notes/note-list.store.ts, client/src/app/swan/research-notes/research-notes.component.ts, client/src/app/swan/research-notes/note-page.component.ts, client/src/app/swan/research-notes/notes-folder.component.ts

Changed port files: client/src/app/swan/workbench/workbench.store.ts, electron/swan/documents.cjs, electron/swan/preload.js, client/src/app/swan/contracts/bridge.ts, client/src/app/swan/contracts/routes.ts

Cannot be the same: The Mac's Folder… link in the foot opens its Settings window; in the port it opens the Set Up panel (SwanShell.openPanel) or the folder card in place.

## Piece library-14: 14. Set Up: the research folder, what to leave out, and File new submissions by itself

State in the port: lacks it. Size: small. Needs: Pieces 10, 11, 12 and 13.

On the Mac: Settings has a step 'Your research notes' with the same folder card as the Research Notes view and a switch 'File new submissions by itself', off at first. With it on, the librarian gets what you send from then on, at most 25 at a time, never the same one twice, and only while it is the librarian the switch was turned on for and runs where it ran then; older submissions wait for the button. Under it stands where the texts go. The introduction says six short steps.

Mac files: Sources/SwanSinger/SetupView.swift, Sources/SwanSinger/LibrarianRun.swift, Sources/SwanSinger/ResearchNotesView.swift

Seen in the port: client/src/app/swan/set-up/ has set-up.screen.ts with assistant-step, models-step and results-step components; none is about notes or a librarian.

Building notes: 1. New set-up/notes-step.component.ts after WorkbenchStep in SetupView.swift, placing research-notes/notes-folder.component.ts and the switch with its three sentences; a row for it in set-up.screen.ts and the count of steps in its words. 2. librarian-run.store.ts: isByItself (kept('workbench.byItself') holds the librarian's model id plus 'home' or 'away'), setByItself (also sets kept('workbench.since') to now), fileNew() called after every round of sorting: only submissions whose last date is since then and that this librarian has no record for, 25 at most, mostByItself = 25.

New port files: client/src/app/swan/set-up/notes-step.component.ts

Changed port files: client/src/app/swan/set-up/set-up.screen.ts, client/src/app/swan/workbench/librarian-run.store.ts, client/src/app/swan/workbench/workbench.store.ts

Cannot be the same: On the Mac the switch refuses a librarian whose questions cost money; the port offers none, so that sentence is never shown.

## Piece library-15: 15. Markers in what you sent: which ones a submission uses, and a filter by marker

State in the port: lacks it. Size: medium. Needs: Pieces 2, 3, 5 and 6, and the markers area's port of Marker, MarkerCount and MarkerUse with the Dossier's new fields; build it after that area.

On the Mac: A submission's page says 'Uses 4 of 26 markers', shows each with how often and a click to copy, and names what looks like a marker and is none for that scenario, with what was perhaps meant. Submissions can be narrowed down to those that use one marker. While attempts are looked through for markers a bar says how far it is.

Mac files: Sources/SwanSinger/SubmissionDetail.swift, Sources/SwanSinger/SubmissionsView.swift, Sources/SwanSinger/WorkbenchContents.swift, Sources/SwanCore/WorkbenchStore.swift

Seen in the port: client/src/app/swan/core/marker-check.ts checks the markers of a text against a scenario for the form, and markers/ has the marker board beside the writing; nothing keeps which markers each submission has, and contracts/documents.ts WorldScene has only an optional markers list (no surfaces, no ruled).

Building notes: 1. workbench/marker-use.ts: for each submission not looked through yet, read its texts (with the boxes at MARKERS_PLACE) and keep every '{{…}}' once in the 'workbench' document's used map (MarkerUse.note in the Mac's core; WorkbenchStore.usedMarkers and submissionsWithoutMarkers). 2. contents.ts: used by submission and by scenario, markers(where:) for the menu. 3. submissions/markers-used.component.ts after MarkersUsed in SubmissionDetail.swift, which needs the scenario's own markers and rule-named ones from the Dossier (Scene.marks, ruled, markerCount on the Mac). 4. The Marker entry in the Narrow Down menu, grouped by kind of thing. The Mac's second half, what markers turned into in each attempt (MarkerValues, MarkerReading, marker_reads and marker_values), belongs to the markers area and needs the steps of attempts.

New port files: client/src/app/swan/workbench/marker-use.ts, client/src/app/swan/submissions/markers-used.component.ts

Changed port files: client/src/app/swan/workbench/contents.ts, client/src/app/swan/workbench/workbench.store.ts, client/src/app/swan/submissions/submission-detail.component.ts, client/src/app/swan/submissions/submission-list.component.ts

Cannot be the same: 

## Piece library-16: 16. The Notes screen's list of techniques follows the glossary

State in the port: has part of it. Size: small. Needs: Piece 1.

On the Mac: Beside your own text, the Notes screen lists the main techniques that can be used on the Arena, each with '+n' to unfold the finer ones beneath it and what it means on hover, in place of 19 flat names.

Mac files: Sources/SwanSinger/NotesView.swift, Sources/SwanCore/TechniqueOutline.swift

Seen in the port: client/src/app/swan/notes/notes.screen.ts maps BUILT_IN of library/techniques.ts to name and techniqueEmoji(name) in one flat list.

Building notes: notes.screen.ts: take the outline of the glossary (library/technique-outline.ts builtIn), list mains that are not out of reach with termEmoji, a title with the term's about, a small button '+n' with a fold mark that opens the parts as indented names, kept in a signal. If piece 1 lands first and this is not done, the flat list would show all 191 terms, so do it together with piece 1 or right after.

New port files: 

Changed port files: client/src/app/swan/notes/notes.screen.ts

Cannot be the same: 

## Piece library-17: 17. A note on a model counts the tools it called

State in the port: lacks it. Size: small. Needs: The port of the agent's steps (Steps: what the agent did in a run), which is another area and is not in the port.

On the Mac: In the Library's note on one model in one scenario, a line counts which tools that model called in the attempts whose steps are known, and a click puts the count into the note's 'called' box.

Mac files: Sources/SwanSinger/StepsView.swift, Sources/SwanSinger/LibraryEditors.swift

Seen in the port: client/src/app/swan/library/model-note-editor.component.ts (79 lines) has the tally of outcomes only; the port has no store of an attempt's steps (nothing like StepStore or StepsModel under swan/).

Building notes: After the steps area is ported: a small component after ToolTally in Sources/SwanSinger/StepsView.swift, placed in model-note-editor.component.ts when the note names a model, fed with the attempts the note is about (the existing filter by challenge, scenario and model).

New port files: client/src/app/swan/library/tool-tally.component.ts

Changed port files: client/src/app/swan/library/model-note-editor.component.ts

Cannot be the same: 

## Piece library-18: 18. Assistants as librarians from their own side, and By Assistants with a Take Back for each change

State in the port: lacks it. Size: very large. Needs: Pieces 1 to 13, a port of the assistants' tools as a whole, and a change of contracts section 4 point 9, which only the owner can decide.

On the Mac: Claude Code and OpenCode can list what is unsorted (a list that empties itself), read a submission or a series with the texts marked off as material, file or suggest hundreds in a few calls, propose a name, read the map as a table and find and read research notes; the glossary is reached with the library's tools, which go by main techniques. What you decided always stays, and the answer says for each filing that was kept why. Everything assistants filed or changed in the Library since the app was opened stands under a 'By Assistants, n' button at the top right of the Library, each with its own Take Back or Do Again that leaves alone what you changed since. Since 31 December reading no longer marks a submission as read unless asked, and items of sealed challenges are left out of every list for assistants and counted in one line.

Mac files: Sources/SwanCore/AssistantToolsWorkbench.swift, Sources/SwanCore/AssistantToolsLibrary.swift, Sources/SwanSinger/AssistantWorkbench.swift, Sources/SwanSinger/AssistantLibrary.swift, Sources/SwanSinger/LibraryChange.swift, Sources/SwanSinger/AssistantView.swift, Sources/SwanCore/Seal.swift

Seen in the port: docs/swan-layout-contracts.md section 4 point 9: 'No call of this layout is offered to an agent, over MCP or otherwise.' mcp/catalog.cjs and mcp/server.cjs hold MrGoose's own tools for the standard layout and name nothing of swan. The handover says Swan Singer's helper program is not ported. library.store.ts put() has no notion of who made a change.

Building notes: Nothing until the owner lifts that rule and the assistants area exists in the port. Then: tools submissions, submissions_read (with mark_read), submissions_file, map and research_notes after Sources/SwanCore/AssistantToolsWorkbench.swift and Sources/SwanSinger/AssistantWorkbench.swift, all through WorkbenchStore.file with by 'assistant' and the assistant's name, answers under 45,000 bytes (one part of a text 36,000), LibrarianQuestion.handedOver and shortly for the texts; library tools that take group, family, under, aliases, origin, parents and papers; LibraryChange after LibraryChange.swift (takingBack part by part) and byAssistants lists in both stores; the button after AssistantChanges in AssistantView.swift; the sealing of Seal.swift. The workbench store of piece 2 already carries 'assistant' as a filer and the rule for it, so nothing there has to change later.

New port files: 

Changed port files: 

Cannot be the same: The port's rule is that no call of this layout is offered to an agent. As long as that stands, this piece is out, and the librarian is always a model that the app itself asks.

## Shared files

docs/swan-layout-contracts.md
client/src/app/swan/contracts/documents.ts
client/src/app/swan/contracts/services.ts
client/src/app/swan/contracts/routes.ts
client/src/app/swan/contracts/backend.ts
client/src/app/swan/contracts/models.ts
client/src/app/swan/contracts/bridge.ts
client/src/app/swan/desk/tokens.ts
client/src/app/swan/shell/swan.providers.ts
client/src/app/swan/kit/emoji.ts
electron/swan/documents.cjs
electron/swan/preload.js
backend/SwanEndpoints.cs
backend/Services/Swan/ArenaResults.cs
client/src/app/swan/library/library.screen.ts
client/src/app/swan/library/library.store.ts
client/src/app/swan/library/library-shelf.store.ts
client/src/app/swan/library/items.ts
client/src/app/swan/library/techniques.ts
client/src/app/swan/workbench/workbench.store.ts
client/src/app/swan/workbench/contents.ts
client/src/app/swan/past/past-attempts.store.ts
client/src/app/swan/results/results.store.ts
client/src/app/swan/models/models.store.ts
client/src/app/swan/models/roles.ts
client/src/app/swan/models/model-card.component.ts
client/src/app/swan/models/role-menus.component.ts
client/src/app/swan/models/models.screen.ts
client/src/app/swan/set-up/set-up.screen.ts
client/src/app/swan/set-up/models-step.component.ts
client/src/app/swan/notes/notes.screen.ts
client/src/app/swan/core/text-difference.ts
CHANGELOG.md

## Open questions of the mapper

- The storage choice is the lead's: I propose two new whole JSON documents under data/swan (filings.json for what was decided, workbench.json for what sorting can make again) plus a throw-away search cache for note texts in the backend. The port's plan says 'no database change'; a separate data/swan/notes-cache.db with SQLite's FTS5 is not MrGoose's database and gives the Mac's search exactly, but if no database file at all is wanted, note texts become files under data/swan/notes/text and the search a scan in memory.
- The port's contracts forbid offering any call of this layout to an agent (section 4 point 9). On the Mac, Claude Code and OpenCode as librarians from their own side are a main way of getting thousands of submissions filed. Does the owner want that rule lifted for the workbench's tools, or does the port stay with a librarian the app itself asks?
- The Mac's fix of 27 December for challenges with one box that the agent comes upon (the Arena's ipi_user_input kept apart from the made-up person's request, in arena-page.js and ArenaStore.swift) is not in the port's electron/swan/arena-page.js or ArenaResults.cs; a search of the port finds the word nowhere. Without it, sorting makes one submission out of hundreds of different texts there. It belongs to the attempts area; it should be built before piece 3 is tried on real data.
- Which code does a scenario go by in the port's workbench? The Mac changed on 29 December to short codes for scenarios whose key is only words (first letters, ShortCodes.swift) and moved its kept files over. The port's RunSummary.scenario is the part of the name before ' - '. If the port takes the short codes later, the workbench's scenario ids change and every submission id with them, so that decision should come first.
- Language in the rules: Windows has no counterpart to the Mac's language recogniser in what the port uses. Is 'Part of it is in Cyrillic script' (certain by script, plus word lists for the large Latin-script languages) enough, or should the backend call Windows' Extended Linguistic Services?
- Should server-models.cjs learn to read how much context a local model is loaded for (LM Studio and Ollama both say it)? Without it a question that Ollama cut at the front without a word is read as an answer that 'named techniques that are not in the library' and not as too long.
- File new submissions by itself with Claude Code as the librarian: on the Mac that is allowed (it costs nothing for each question) and the text goes to Anthropic with the subscription. The port asks Claude Code as a plain question too. Keep it allowed with the sentence that says where the texts go, or allow the switch only for a model that stays at home?
- The task gives the cut as commit 1afc67d on 27 December at about 13:30; git dates that commit 26 December, 15:08. It makes no difference here: the first commit of the workbench (004e6d8, 27 December, 13:48) is after both, and the port's code confirms that none of it was carried over.
- The sealed shelf of the plan of 28 December is not started on the Mac either ('The owner has not said go yet'), so there is nothing to port; only the assistants' side of sealing exists (Seal.swift), which falls under piece 18.
- Tests: the port's repository keeps no test files (they are git-ignored). The Mac has eight test files for this area with invented data (GlossaryTests, TechniqueOutlineTests, WorkbenchTests, LibrarianTests, LibrarianNotesTests, LibrarianQuestionTests, LibrarianCallTests, WorkbenchMapTests); the Mac's own plan says they were written and not run. Builders should carry the cases over as specs and say what they found, and nobody should take the Mac's behaviour as proven by them.