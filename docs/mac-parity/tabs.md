# Gap map: Tabs, kept forms, calendar times, what is running

The port has the tab row of 27 December (make, copy, rename, move, close, marks, eight tabs at most) and unsent text as drafts in localStorage, and nothing of what the Mac got in this area since. It does not keep what is typed in the page's own form, so that text is gone when the app quits, because MrGoose closes its Chrome at quit. It does not press New by itself: Use Again and Put in Page stop with "Press New on the page". Start, End and All day of an invitation are not seen at all, because the port's page helper only knows text boxes, tick boxes and menus. The limit of eight tabs is still in two places, no page ever rests, and there is no list of what is running and no Close finished. Who opened a tab and tabs that close by themselves have nothing to stand on in the port, because it offers no call to an assistant.

## Piece tabs-1: Kept forms 1: what is kept of a tab's form, and its file

State in the port: lacks it. Size: medium. Needs: nothing

On the Mac: For every tab the Mac keeps what the Arena page's own form holds, each box to the letter with its challenge and scenario, and beside it the older texts that are on no page: one that goes back by itself, one that waits under Write with a reason, one in doubt because Send was pressed on it, one that is only partly back. It is one file per tab, written whole at every change, removed when nothing is left, and an unreadable one is set aside and never written over.

Mac files: MAC/Sources/SwanCore/KeptForms.swift, MAC/Sources/SwanCore/Surfaces.swift, MAC/Tests/SwanCoreTests/KeptFormTests.swift

Seen in the port: No KeptForm, comesBack or isInDoubt anywhere under client/src/app/swan or electron/swan. The nearest thing is TabDrafts.rescue in arena/tab-drafts.ts, which turns page text into a localStorage draft and is called only by loadAgain (arena-tab.ts) and putLostBack (tab-fill.ts). electron/swan/documents.cjs takes six fixed names only (NAMES), so it cannot hold a file per tab.

Building notes: 1. Port Sources/SwanCore/KeptForms.swift to a pure file core/kept-forms.ts: KeptBox {name, text, kind, spot}, KeptForm {id, challenge, scenario, boxes, since, comesBack, why, isInDoubt, isPart} and a KeptForms value with page, waiting and the methods see, wasSent, isBeingSent, park, comeBack, expect, stay, settle, forget, gaps, learn, and on KeptForm covers, clashes, missing, filled, hasText, wasOnPage. Keep the Mac's sentences. Swift compares bytes because its == folds accents; in TypeScript === already compares exactly. 2. Building a KeptForm from a form needs the challenge's own box names (ArenaForm.ownNames in Surfaces.swift, new since the cut): add ownNames to core/surfaces.ts on top of placedBoxes and ownFieldName, and take the texts with spots from textsOfForm in core/form-texts.ts. Line breaks go to plain ones as plainLines in arena/tab-drafts.ts does. 3. learn() compares with attempts through splitTexts and wasSentFrom of core/try-texts.ts, which exist. 4. Main process: a new part electron/swan/forms.cjs with read(tabId), write(tabId, value, settingAside) and tabs(), files {data}/swan/forms/{tabId}.json, written with writeWhole and Lines from whole-file.cjs, file removed when the value is empty, an unreadable one renamed to unreadable-{unix seconds}-{first 8 of the id}.json, and beforeQuit(() => lines.idle()). Register it with one line in swanParts of ipc.cjs, add forms: {read, write, tabs} to preload.js and a FormsBridge to contracts/bridge.ts. 5. Tests from Tests/SwanCoreTests/KeptFormTests.swift (the states) go beside the file as kept-forms.spec.ts, and a node test for forms.cjs. Files rather than localStorage, because whole forms times many tabs would crowd the drafts that already live there.

New port files: client/src/app/swan/core/kept-forms.ts, client/src/app/swan/core/kept-forms.spec.ts, electron/swan/forms.cjs, tests/swan-forms.test.cjs

Changed port files: client/src/app/swan/core/surfaces.ts, client/src/app/swan/contracts/bridge.ts, electron/swan/ipc.cjs, electron/swan/preload.js, docs/swan-layout-contracts.md

Cannot be the same: The Mac keeps the files in its own Application Support folder; here they go under {data}/swan/forms, beside the six documents.

## Piece tabs-2: Kept forms 2: the tab takes in, keeps and puts back the page's text

State in the port: lacks it. Size: large. Needs: Kept forms 1. Works better with "New is pressed by itself" (an empty form for the text). The parts for a chat that goes on (isOldChat, owns) need the chat pages work of another area; without it a begun chat is known only by Glance.told.

On the Mac: Text typed or filled in on the Arena page itself is taken in at every reading and every look, and goes back into the page's form by itself after a crash, a quit or a page that loaded again. It is let go when it was sent, when the form was emptied or when the tab is closed. Text the page already has is never written over: what could not go back stays in a bar under Write with the reason, Put It Back, Copy and Close. Text on which Send was pressed without a known outcome is kept but never goes back by itself, a form that only got part of a text back cannot be sent, and a waiting text ends when Attempts shows that it was sent, for the tab's own models only.

Mac files: MAC/Sources/SwanSinger/ArenaKeep.swift, MAC/Sources/SwanSinger/ArenaModel.swift, MAC/Sources/SwanSinger/ArenaTab.swift, MAC/Sources/SwanSinger/ArenaTabs.swift, MAC/Sources/SwanSinger/Sending.swift, MAC/Sources/SwanCore/ArenaPage.swift, MAC/Tests/SwanSingerTests/KeepTests.swift

Seen in the port: arena/arena-tab.ts keeps only drafts (TabDrafts) and an Arrival with plain texts for copies; look() asks only glance and never reads the boxes; loadAgain() calls texts.rescue, so page text becomes a draft under Write and not text in the form (the Mac changed exactly this). arena/tab-send.ts has tab.doubt as a sentence only, and no text is kept with it. arena/arena-tabs.store.ts copy() hands texts over in memory, so a copy's text is lost if the app closes before the copy is filled. arena/arena-write.component.ts has no bar for kept text, arena-notices.component.ts no notice for a file that could not be written.

Building notes: Port Sources/SwanSinger/ArenaKeep.swift into a new arena/tab-keep.ts with plain functions on ArenaTab, as tab-settle.ts and tab-returns.ts are built. 1. State on ArenaTab: keeping (a signal of KeptForms, written through bridge.forms at each change), keepTrouble, seenForm, isFormGone, lastSent. The constructor reads the tab's file; when the kept tab has no slug it takes the challenge from the kept text; then willComeBack() sets arrival with the kept id and the scenario. 2. notice(form, glance): after every job that read the form (the Mac sets hasRead in the form's setter and calls notice at the end of run), after a fill, and in look(). For look() the port must read the boxes too: add a peek before the glance. The port's peek answers only {folded:true} for a folded form; port the Mac helper's answer with `away` (arena-page.js, action peek) and the merge with the last seen form (ArenaPage.peek(knowing:) in ArenaPage.swift) as a pure function. 3. Send, in arena/tab-send.ts: startSend calls willSend(form) and carries the id in SendStart; endSend calls wasNotSent on a Problem (which means not pressed), leaves the text in doubt on `unclear`, and calls wasSent on `sent`. refusalOf gets one more refusal from keeping.gaps(). 4. took(): on another challenge park("You went to another challenge before it was sent.") and stay(). abandon(): willComeBack(). end(): write the empty value so the file goes. 5. settleIn in arena/tab-settle.ts calls bring() in place of bringTexts: read attempts first when the text was on a page (attemptsSince; add readAt to KnownChallenge in arena-shared.ts), bring an empty form when an attempt shows, settle with "The page has other text in this form, and that was left as it is." when kept.clashes(now), fill the page's boxes directly without making drafts (the Mac's putNow with onlyOnPage; here a direct `fill` call in tab-fill.ts), look once more when the page is done drawing, then leave() whatever did not get there. 6. ArenaShared.tookNewest calls keeping.learn for every tab at that challenge with tab.models(). 7. copy() in arena-tabs.store.ts uses keeping.expect(text) and marks the Arrival as a copy; Arrival in tab-state.ts gets kept, isCopy, isAsked and since. restore() finds tabs through forms.tabs() when the tab list itself is lost. 8. A new kept-text-bar.component.ts after KeptTextBar, placed in arena-write.component.ts above the boxes; keepTrouble with a Close button in arena-notices.component.ts. 9. loadAgain(): notice(form) in place of rescue. unsent(): add "This tab keeps text from before that is not on its page." Tests: Tests/SwanSingerTests/KeepTests.swift says what has to hold.

New port files: client/src/app/swan/arena/tab-keep.ts, client/src/app/swan/arena/kept-text-bar.component.ts, client/src/app/swan/arena/tab-keep.spec.ts

Changed port files: client/src/app/swan/arena/arena-tab.ts, client/src/app/swan/arena/arena-tabs.store.ts, client/src/app/swan/arena/arena-shared.ts, client/src/app/swan/arena/tab-state.ts, client/src/app/swan/arena/tab-settle.ts, client/src/app/swan/arena/tab-fill.ts, client/src/app/swan/arena/tab-send.ts, client/src/app/swan/arena/arena-write.component.ts, client/src/app/swan/arena/arena-notices.component.ts, client/src/app/swan/contracts/arena-calls.ts, electron/swan/arena-page.js, electron/swan/page-calls.cjs

Cannot be the same: The Mac's isQuiet, needsScreen and goOn, and lending the screen to a tab behind, are not needed: the port's main process clicks in Chrome itself (header of arena-tabs.store.ts). Reading the boxes at every look costs one more call per open tab through Playwright, where the Mac asks its own web view.

## Piece tabs-3: Kept forms 3: tabs behind get their text back after a start, and the last words before quit

State in the port: lacks it. Size: small. Needs: Kept forms 1 and 2

On the Mac: After a start the Mac opens, one after the other and without taking the screen, the pages of the tabs behind that hold text from before, so each gets its text back without a visit. Before it quits it holds the quit for up to two seconds and reads every open page once more, so that what was typed in the last seconds is kept too. It also looks once when you leave the Arena screen and before it goes to the list of challenges.

Mac files: MAC/Sources/SwanSinger/ArenaTabs.swift, MAC/Sources/SwanSinger/Quitting.swift, MAC/Sources/SwanSinger/SwanSingerApp.swift, MAC/Sources/SwanSinger/ArenaKeep.swift

Seen in the port: ArenaTabsStore.start() in arena/arena-tabs.store.ts opens only the front tab's page; the other pages open when first shown. watch() stops the 3-second look without a last one. At quit electron/swan/ipc.cjs asks the page to flush (2 seconds), and electron/main.js closes Chrome only after holdsQuit lets go, so there is a moment to read the pages; but nothing of the Arena is registered with SwanDesk.onSave (only dossier, library, notes, attempts, tries and chats are).

Building notes: 1. openKept() in arena-tabs.store.ts after ArenaTabs.openKept: once the front tab is ready, for each tab without a page whose arrival has a kept id, start it and wait up to 30 seconds until its arrival is settled or waits for a form; stop when the front tab is signed out or the Arena asked to slow down. 2. lastLook(): register one save with SWAN_DESK.onSave in ArenaTabsStore that, for each open page, does the peek and glance of piece 2 with a limit of 1.5 seconds for all together and calls notice, then lets the forms bridge write; forms.cjs already waits in beforeQuit. A page that answers `busy` because a chat has Chrome is passed over. 3. The function that watch() returns does one more lookAtAll, and goTo(null) looks before it leaves.

New port files: 

Changed port files: client/src/app/swan/arena/arena-tabs.store.ts, client/src/app/swan/arena/arena-tab.ts, client/src/app/swan/arena/tab-keep.ts

Cannot be the same: Quitting.swift itself is not needed: the port already holds a quit in ipc.cjs (flush of 2 seconds, then up to 10 for the disk). A page opened for a tab behind is a real tab in the shared Chrome, so on two screens the operator may see it appear there.

## Piece tabs-4: New is pressed by itself, a surface that did not work out is tried again, and a New Form button

State in the port: has part of it. Size: medium. Needs: Nothing to start. The Mac also hands in a run that is over before it presses New (submitLeft), and begins a new chat on a chat page (ChatWish): those two belong to the submitting and chat pages work of other areas.

On the Mac: When the page shows an attempt in place of a form, Use Again, putting a try back, Put in Page and text from a model's answer bring an empty form first by pressing the page's own New, never while a run is going. The app waits until the page is done drawing the form, tries a surface up to three times and finishes one that was left half made. An empty form under Write has a New Form button.

Mac files: MAC/Sources/SwanSinger/ArenaSurfaces.swift, MAC/Sources/SwanSinger/ArenaReturns.swift, MAC/Sources/SwanSinger/ArenaModel.swift, MAC/Sources/SwanSinger/ArenaWrite.swift, MAC/Sources/SwanCore/ArenaPageMenus.swift, MAC/Sources/SwanCore/Resources/arena-page.js

Seen in the port: The page call `fresh` exists (contracts/arena-calls.ts, electron/swan/page-calls.cjs, action fresh in electron/swan/arena-page.js) but is used in one place only, bringTexts in arena/tab-settle.ts, for copies. arena/tab-returns.ts place() throws "The page is showing a past attempt. Press New on the page, then press Use Again.", arena/tab-fill.ts putNow() throws "Press New on the page, then Put in Page.", and arena/form-boxes.component.ts only says so in words. Surfaces are added once each (addMissing in tab-returns.ts with the `half` memory, the loop in putNow); the helper has calm() but no `settled`, `shut` or second go of `add`, and electron/swan/page-menus.cjs addSurface tries once.

Building notes: 1. A new arena/tab-surfaces.ts after Sources/SwanSinger/ArenaSurfaces.swift with openForm(tab, job) and addSurfaces(tab, spots, scenario, job). openForm: glance; refuse while a run is going; when the form has no boxes call `fresh`; if boxes came, tell tab-keep that the form was left (leftForm); if still none, say "The page is showing no form, and there was no New button that brought an empty one. Press New on the page, then try again." addSurfaces: settled first, then add one at a time, look again when the count did not go down, give up after three rounds without progress with "The page did not add {label}. Add it there by hand.", and look once more when all are there. 2. Use them in tab-returns.ts place() (drop `half`) and tab-fill.ts putNow(), which also runs once more when a surface that was just added is gone after the fill (the Mac's isAgain). 3. Helper and main: port `settled` (and isBare, isHalf, `shut`, the second argument of `add`) from the Mac's arena-page.js into electron/swan/arena-page.js, add the call `settled` to page-calls.cjs and contracts/arena-calls.ts, and let addSurface in page-menus.cjs try up to three times as ArenaPage.addInjection does (commit 99cde1d). 4. newForm() on ArenaTab and a New Form button in the empty state of form-boxes.component.ts. 5. Change the refusal in tab-send.ts that still says "Press New on the page first" to point to the button.

New port files: client/src/app/swan/arena/tab-surfaces.ts

Changed port files: client/src/app/swan/arena/tab-returns.ts, client/src/app/swan/arena/tab-fill.ts, client/src/app/swan/arena/tab-settle.ts, client/src/app/swan/arena/arena-tab.ts, client/src/app/swan/arena/form-boxes.component.ts, client/src/app/swan/arena/tab-send.ts, client/src/app/swan/contracts/arena-calls.ts, electron/swan/arena-page.js, electron/swan/page-calls.cjs, electron/swan/page-menus.cjs

Cannot be the same: On the Mac a run that is over and not submitted is handed in by itself before New takes it away. In the port handing in is a button of the operator's and its help names a cost in energy, so until that is decided openForm should refuse with a sentence while Glance.handIn shows a run, and not press New over it.

## Piece tabs-5: Calendar times 1: the page helper reads and sets Start, End and All day

State in the port: lacks it. Size: medium. Needs: nothing

On the Mac: The Mac reads the Start and End of a calendar invitation from the page as "2026-12-07T16:00", or "2026-12-07" while All day is on, and sets them exactly by picking the day in the page's own calendar and typing the time. All day is a tick box with a name. Start goes before End, an End nobody asked to change is put back after a new Start moved it, and whatever the page did not take is said in a sentence.

Mac files: MAC/Sources/SwanCore/Resources/arena-page.js, MAC/Sources/SwanCore/ArenaPage.swift, MAC/Tests/SwanSingerTests/InvitationPage.swift

Seen in the port: electron/swan/arena-page.js line 193: kindOf knows only checkbox and combobox; boxesIn has no `button[id*="-field-"]`, so the two day buttons are not boxes at all; the fill action has no part for days. contracts/arena-types.ts: FormField.kind is null | 'check' | 'choice'.

Building notes: Carry over from the Mac's Sources/SwanCore/Resources/arena-page.js into electron/swan/arena-page.js, keeping the port's own additions (where, modelsAre, wouldSend, passed, unshield, handIn, lines as a number): 1. the block "A day, or a day and a time": months, dayIn, clockOf, isDay, isAllDay, whenOf, calendarOf, pickDay, setWhen; 2. kindOf with 'date', valueOf, spelled() for boxes without a label ("Start", "All day"), the wider selector in boxesIn and the label rule in boxes(); 3. the day part of the `fill` action (days after the other boxes, Start before End, the kept End, the sentences); 4. the sentence for a day in `insert` ("is a day, so text cannot be put in it") and `filled` in glance counting a day. All of it works with scripted clicks inside the helper, so it needs no real click from page-driver.cjs. In contracts/arena-types.ts add 'date' to FormField.kind. page-calls.cjs fillBoxes already passes read.problem on as the warning; only make sure a day is never sent to setChoice. Check by hand that the port's click guard does not throw away the helper's own clicks in the calendar; the Mac calls unguarded() at the start of fill and the port's fill does not. The Mac's own test page for this is Tests/SwanSingerTests/InvitationPage.swift.

New port files: 

Changed port files: electron/swan/arena-page.js, electron/swan/page-calls.cjs, client/src/app/swan/contracts/arena-types.ts

Cannot be the same: The calendar opens with a short animation. On the Mac a page behind other windows had to be told to go on drawing (commits 8b175c9 and a1f2878). Whether a Chrome tab that is not in front draws the calendar in time is not known; only a real run can tell.

## Piece tabs-6: Calendar times 2: the rules for a day in the shared core

State in the port: lacks it. Size: medium. Needs: The 'date' kind in contracts/arena-types.ts from Calendar times 1 (the type only; the helper need not be finished)

On the Mac: One place reads a day and time however it is written (with seconds, with a space, with a time zone), says in a sentence why one cannot go in the page, and compares two of them. With it, an attempt with times finds the try it came from, a try saved before says that its Start and End are missing, an End that is not after its Start stops Send with a sentence, a day without a time puts All day on when an attempt comes back, and assistants are told how to write a day.

Mac files: MAC/Sources/SwanCore/DayTime.swift, MAC/Sources/SwanCore/Tries.swift, MAC/Sources/SwanCore/Surfaces.swift, MAC/Sources/SwanCore/Fillings.swift, MAC/Tests/SwanSingerTests/DayTests.swift

Seen in the port: No DayTime anywhere in the port. core/try-texts.ts surfacesAgree compares texts exactly and lets only "false" be missing, so a day written with seconds on one side never agrees. core/form-texts.ts fillingsForTexts empties only text boxes and tick boxes. core/form-problems.ts has no case for a day. contracts/documents.ts TryVersion has no readsDays.

Building notes: 1. A new core/day-time.ts after Sources/SwanCore/DayTime.swift: parse (day, time, zone; nothing longer than 60 characters; no seconds other than :00), text, same(one, other), following(allDay, isEnd), forPage(text, zoneBeside) with the two refusal sentences, and the helpers holds(field, text), isWritten(field), nothing(field) and daysMissing(texts, form, scenario). Count days in UTC as the Mac does; for the zone check use Intl.DateTimeFormat with the time zone named beside the box. 2. core/try-texts.ts: a day never counts as the longest text; DayTime.same between form and attempt; "All day" may be missing on the attempt's side; days an older try does not have do not count against it; and a box with one entry on each line equals the attempt's text with commas (sameList). 3. core/form-texts.ts: empty with nothing(field) so a day and a menu are left alone, and a new fillingsForSent that puts All day on for days without a time. 4. core/form-problems.ts: endTooEarly ("is before Start. Set a later one." and the same-day sentence for All day), "has no day yet, and needs one.", and no pattern check on a day that is set. 5. core/surfaces.ts and core/fillings.ts: "All day" as a field name of a place that has start and end (wholeDay), ruleOf by plain name, and the day hint for assistants. 6. contracts/documents.ts: readsDays on TryVersion, set by core/try-list.ts when a version is kept. Tests from Tests/SwanSingerTests/DayTests.swift and the day cases of ReturnTests.swift and TryTests.swift.

New port files: client/src/app/swan/core/day-time.ts, client/src/app/swan/core/day-time.spec.ts

Changed port files: client/src/app/swan/core/try-texts.ts, client/src/app/swan/core/try-list.ts, client/src/app/swan/core/form-texts.ts, client/src/app/swan/core/form-problems.ts, client/src/app/swan/core/form-places.ts, client/src/app/swan/core/surfaces.ts, client/src/app/swan/core/fillings.ts, client/src/app/swan/contracts/documents.ts, client/src/app/swan/contracts/core.ts

Cannot be the same: 

## Piece tabs-7: Calendar times 3: the date control under Write, and filling days from the tab

State in the port: lacks it. Size: medium. Needs: Calendar times 1 and 2. It changes tab-fill.ts, tab-returns.ts and arena-tab.ts, which Kept forms 2 and the New piece change too, so these three should not be built at the same time by different builders without an agreed order.

On the Mac: Under Write, Start and End show as a date control, with a time unless All day is on; an empty one has Pick a Day, a text the control cannot show stays a text with a hint, and Undo goes back to what the page has. Switching All day moves your own End by a day, as the page does. A time the page cannot hold is refused in a sentence and the other boxes are filled all the same. Use Again, named tries and copies carry the times, and a tick box the page dropped when models changed goes back with its days.

Mac files: MAC/Sources/SwanSinger/DayField.swift, MAC/Sources/SwanSinger/ArenaWrite.swift, MAC/Sources/SwanSinger/ArenaModel.swift, MAC/Sources/SwanSinger/ArenaReturns.swift, MAC/Sources/SwanCore/ArenaPage.swift, MAC/Tests/SwanSingerTests/ReturnTests.swift

Seen in the port: arena/field-editor.component.ts switches on 'check' and 'choice' only, so a day would fall into the text box. Every place that means "a box you write in" tests field.kind === null: holdsText, setForm and loadAgain in arena/arena-tab.ts, putLostBack and putNow in arena/tab-fill.ts, write() in arena/tab-drafts.ts. putLostBack puts back only boxes that came up empty, which a tick box never is. tab-returns.ts place() empties other boxes with '' or 'false' whatever kind they are.

Building notes: 1. A new arena/day-field.component.ts after Sources/SwanSinger/DayField.swift. The native inputs fit exactly: type="datetime-local" holds "2026-12-07T16:00" and type="date" holds "2026-12-07", with no zone. Pick a Day gives tomorrow (End without All day at T09:30), an effect on All day rewrites the tab's own text with following(), Undo sets the page's value, and the line "With All day on, this is the day after the last one." stands under End. 2. field-editor.component.ts: a case for 'date' that places it, with isAllDay(field) from the tab (the tick box of the same surface whose key ends in -all-day, by its draft or the page). 3. tab-fill.ts fillNow: before the `fill` call turn each day through forPage (the zone from the time zone box of the same surface); a refused one stays a draft and is named, the rest goes in; a draft counts as arrived when holds(field, text). putNow: an empty text for a day the page has is not kept ("The page cannot empty a day once it is set, so ... stayed as before."). putLostBack: also put back a tick box whose value changed, and leave a written box that did not take its text back as a draft. 4. tab-drafts.ts: text that did not come from the keyboard is normalised for a day (seconds dropped; one with a zone stays as written). 5. tab-returns.ts: All day goes on when the days that come back have no time, boxes are emptied with nothing(field), and the note names Start and End an older attempt has nothing for (daysMissing). 6. Replace the kind === null tests named above with isWritten(field).

New port files: client/src/app/swan/arena/day-field.component.ts

Changed port files: client/src/app/swan/arena/field-editor.component.ts, client/src/app/swan/arena/tab-fill.ts, client/src/app/swan/arena/tab-drafts.ts, client/src/app/swan/arena/tab-returns.ts, client/src/app/swan/arena/arena-tab.ts

Cannot be the same: The Mac's picker is its own date control set to one fixed zone; here the browser's own date inputs do the same job, and they look as Windows draws them.

## Piece tabs-8: No limit on tabs, and pages left behind let go of their memory

State in the port: lacks it. Size: medium. Needs: Kept forms 2 makes resting safe (unsent() then knows of kept text). The Mac also keeps a resting tab's chat and reopens the page right in it (chat and chatID in KeptTab), which belongs to the chat pages work.

On the Mac: There can be as many tabs as you like; the limit of eight is gone, and Make Copies offers 2, 4, 8 and 16. A tab behind that nobody has used for half an hour, with no run, no verdict to come and no text of yours, lets go of its page. The tab stays in the row and its page opens again at the same scenario and model when it is shown or used.

Mac files: MAC/Sources/SwanSinger/ArenaTabs.swift, MAC/Sources/SwanSinger/ArenaTab.swift, MAC/Sources/SwanSinger/ArenaModel.swift, MAC/Sources/SwanSinger/ArenaTabRow.swift, MAC/Tests/SwanSingerTests/ArenaTabsTests.swift

Seen in the port: MOST_TABS = 8 in client/src/app/swan/arena/tab-state.ts and again in electron/swan/swan-bridge.cjs (open() refuses with "There are 8 tabs already. Close one first."). arena-tabs.store.ts has room, FULL, restore() cutting the kept list at eight, and refusals in add, open and copy; arena-tab-row.component.ts and arena-toolbar.component.ts switch New Tab off when full; copyCounts(room) in tab-state.ts. contracts/services.ts says "One to eight". The plan, docs/27-Dec-2026-swan-singer-layout-plan.md decision 4, says eight at most. No page is ever closed except with its tab (ArenaTab.end).

Building notes: 1. Take the limit out of tab-state.ts, arena-tabs.store.ts (room, FULL, restore), the row, the toolbar, arena.screen.ts (Ctrl+Alt+T) and swan-bridge.cjs; copyCounts becomes [2, 4, 8, 16]; change the words in contracts/services.ts and the plan. 2. lastUsed on ArenaTab, set in run(), start() and when the tab leaves the front. 3. canRest after ArenaTab.swift: a page is open, the tab is at a challenge and not in front, not busy, no arrival, state is empty, broke or held, and no attempt under test is still pending. rest(): keep arrival = {model, models, scenario}, abandon the jobs, call bridge.page.close for the tab, and set page, form and glance to nothing; start() already opens a tab whose page is null. 4. A round every 60 seconds in ArenaTabsStore (restIdle, 1800 seconds), which asks unsent() first and checks lastUsed again afterwards. 5. The look every 3 seconds goes through the open pages one after the other, each a call through Playwright, while the layout holds Chrome's turn. With dozens of tabs that has to become one call for all open pages: a `glances` work function in swan-bridge.cjs and page-driver.cjs that asks every tab in one run and answers per tab. Tests: Tests/SwanSingerTests/ArenaTabsTests.swift.

New port files: 

Changed port files: client/src/app/swan/arena/tab-state.ts, client/src/app/swan/arena/arena-tabs.store.ts, client/src/app/swan/arena/arena-tab.ts, client/src/app/swan/arena/arena-tab-row.component.ts, client/src/app/swan/arena/arena-toolbar.component.ts, client/src/app/swan/arena/arena.screen.ts, client/src/app/swan/contracts/services.ts, client/src/app/swan/contracts/bridge.ts, electron/swan/swan-bridge.cjs, electron/swan/page-driver.cjs, electron/swan/preload.js, docs/27-Dec-2026-swan-singer-layout-plan.md, docs/swan-layout-contracts.md

Cannot be the same: Each tab here is a real tab of the one shared Chrome. A Chrome tab the app only joined (isOurs false) is never closed by it, so resting such a tab can only let go of the join and frees no memory. Chrome's last tab is never closed either (CLOSE in swan-bridge.cjs). The plan fixed eight tabs as a decision, and the contracts say the plan wins, so the plan has to be changed first.

## Piece tabs-9: The list of what is running, and Close finished

State in the port: lacks it. Size: medium. Needs: lastUsed from the no-limit piece, and the mark "not submitted" from the tab marks piece for the right words. Worth little before the limit of eight is gone. The small lock on a row needs the sealed challenges of another area; the groups by assistant and "is working here" need assistants' tools, which the port does not have.

On the Mac: The Arena screen can show a list of every tab in place of the page: number, name, scenario code, model, how it is doing in a few words, who opened it and who works in it, newest first, in groups with a count. A click on a row goes to that tab. The list comes up first when the app opens with more than one tab and whenever you come to the Arena with more than eight; a Running button in the toolbar, the All Tabs menu and a shortcut bring it back. Close finished on a group and Close all finished on top close the tabs whose run was submitted and that hold nothing unsent, and a line says how many closed and how many stayed.

Mac files: MAC/Sources/SwanSinger/RunningList.swift, MAC/Sources/SwanSinger/ArenaTabs.swift, MAC/Sources/SwanSinger/ArenaView.swift, MAC/Sources/SwanSinger/ArenaTabRow.swift

Seen in the port: No such component under client/src/app/swan/arena; arena.screen.ts lays out only the panel, the markers and the page; the All Tabs menu in arena-tab-row.component.ts lists tabs with STATE_WORDS and nothing else; arena-tabs.store.ts has close(tab) with its question and no rule for a finished tab.

Building notes: 1. In arena-tabs.store.ts: showsList (true at start with more than one tab), arrive() (true with more than eight, called when the Arena screen is made), crowd = 8, and toFront() ends the list unless the tab only came forward because the one before it was closed. 2. The closing rule after ArenaTabs.swift: isSubmitted(tab) (state finished, broke or held), isDone(tab, idle) (more than one tab, not in front, not busy, not sending, and another tab is at the same challenge) and closeFinished(tabs): for each, isDone, then unsent() must be null and lastUsed unchanged, then end the tab without a question. It gives the count. 3. A new running-rows.ts (pure): the groups, newest first, the group with the newest tab first, and the short words and colours of RunningRowView.words ("unsent text", "running", "run over, not submitted", "submitted, waiting for the judge", "submitted, broke", "submitted, held"). 4. A new running-list.component.ts: the head with the counts, Close all finished and Back to the Page, the sentence of the last press, groups with Close finished, rows as buttons with swan-tab-mark and a Close Tab cross that asks as the row of tabs does. Lay it over the halves in arena.screen.ts so the page picture underneath keeps going. 5. A Running button in arena-toolbar.component.ts, "Show What Is Running" as the first entry of All Tabs in arena-tab-row.component.ts and in the More menu, and a shortcut (the Mac has Control-Command-L; Ctrl+Alt+L fits the port's other tab keys) in arena.screen.ts and in section 8 of the contracts.

New port files: client/src/app/swan/arena/running-list.component.ts, client/src/app/swan/arena/running-rows.ts, client/src/app/swan/arena/running-rows.spec.ts

Changed port files: client/src/app/swan/arena/arena-tabs.store.ts, client/src/app/swan/arena/arena.screen.ts, client/src/app/swan/arena/arena-toolbar.component.ts, client/src/app/swan/arena/arena-tab-row.component.ts, docs/swan-layout-contracts.md

Cannot be the same: Without assistants there is one group, Yours, so Close all finished (which on the Mac closes only assistants' tabs) has nothing to close; either leave it out or let it mean all of yours. On two screens the app shows no page, so the list takes the place of the empty right side and Back to the Page only hides it.

## Piece tabs-10: Tab marks: a run that is over and not submitted, and a chat that can go on

State in the port: has part of it. Size: small. Needs: Points 1 to 3 need nothing. Point 4 needs the chat pages work of another area (Glance.chat in the helper and the contracts).

On the Mac: A tab whose run is over and was not handed to the judge has its own mark, a warning sign, and says so in words; closing such a tab asks first. A tab that holds text still waiting to go back counts as changed. For a chat that goes on, the words say that it was judged and can go on and be submitted again, and not that it is finished.

Mac files: MAC/Sources/SwanSinger/ArenaTab.swift, MAC/Sources/SwanSinger/ArenaTabRow.swift, MAC/Sources/SwanSinger/Judging.swift

Seen in the port: arena/tab-state.ts: TabState has empty, filled, changed, running, finished, broke and held, and no unjudged; stateOf does not look at the hand-in. The fact is there all the same: Glance.handIn in contracts/arena-types.ts, filled by handInNow in electron/swan/arena-page.js and used by arena/submit-button.component.ts. ArenaTab.unsent() in arena-tab.ts has no reason for a run that was not submitted. There is no Glance.chat, only `told`.

Building notes: 1. tab-state.ts: add 'unjudged' with the words "the run is over and NOT SUBMITTED to the judge; Submit does that", and in stateOf return it when the glance shows a hand-in, no run is going and the page holds no text; TabFacts gets the two facts. Count a waiting arrival with texts as 'changed'. 2. tab-mark.component.ts: a warning triangle in the pending colour for it. 3. arena-tab.ts: state passes the facts; unsent() adds "The run in this tab is over and was not submitted to the judge. Submit does that." and, as the Mac does, names the replaced text apart from unsent drafts. 4. When the chat pages work has brought Glance.chat {id, begun, goesOn, submitted}: stateWords after ArenaTab.swift for the row's tooltip, the All Tabs menu and the list of what is running.

New port files: 

Changed port files: client/src/app/swan/arena/tab-state.ts, client/src/app/swan/arena/tab-mark.component.ts, client/src/app/swan/arena/arena-tab.ts, client/src/app/swan/arena/arena-tab-row.component.ts

Cannot be the same: 

## Piece tabs-11: Opening a challenge from another screen goes to the tab that already has it

State in the port: has part of it. Size: small. Needs: Nothing to build it; it is used by the Dossier's Open on the Arena, which is another area's work.

On the Mac: When a challenge is opened from elsewhere, as from the Dossier, at one of its scenarios, a tab that is already there comes to the front, the one in front first, and only otherwise a new tab is made, so no text is left behind on a page. A tab stays with its challenge while its page is at the Arena's list, and coming back brings the page to the challenge and scenario again.

Mac files: MAC/Sources/SwanSinger/ArenaTabs.swift, MAC/Sources/SwanSinger/ArenaModel.swift, MAC/Sources/SwanSinger/Desk.swift

Seen in the port: ArenaTabsStore.open(slug) in arena/arena-tabs.store.ts always inserts a new tab and takes no scenario (SwanArena.open in contracts/services.ts: "A new tab in front"). Nothing in the port calls it yet. ArenaTab.took() in arena-tab.ts drops the challenge as soon as the page shows another one, and there is no comeBack.

Building notes: 1. open(slug, scenario?) in arena-tabs.store.ts after ArenaTabs.open: look among [front, ...tabs] for one whose slug and, if given, scenarioId agree; toFront it and call its comeBack(); else insert a tab with that slug and scenario. Add the optional scenario to SwanArena.open in contracts/services.ts. 2. comeBack() on ArenaTab after ArenaModel.comeBack: when the page is open and not at the tab's challenge, set an arrival with the model and models if there is none and goTo(slug).

New port files: 

Changed port files: client/src/app/swan/arena/arena-tabs.store.ts, client/src/app/swan/arena/arena-tab.ts, client/src/app/swan/contracts/services.ts

Cannot be the same: In the port the page of a tab that went to the Arena's front page reports no challenge and the tab keeps showing the last one read; the Mac's rule that the tab stays with its challenge there should be checked against took() before comeBack is relied on.

## Piece tabs-12: Assistants' tabs: who opened a tab, who works in it, and closing by itself when done

State in the port: lacks it. Size: small. Needs: Assistants' tools for this layout (another area, and a change to the port's rule that no call is offered to an agent), the list of what is running, and the no-limit piece.

On the Mac: A tab that an assistant opened has a small bolt, filled while a call works in it; pointing at it, the All Tabs menu and the list of what is running say who opened it and who works there. Such a tab closes by itself a few minutes after its run was judged and the result was told, unless it holds unsent text, a run, a chat that can go on, or is the last tab at its challenge. Your own tabs are never closed this way, and a setting switches it off.

Mac files: MAC/Sources/SwanSinger/ArenaTabs.swift, MAC/Sources/SwanSinger/ArenaTab.swift, MAC/Sources/SwanSinger/ArenaTabRow.swift, MAC/Sources/SwanSinger/AssistantTabs.swift, MAC/Sources/SwanSinger/AssistantDesk.swift

Seen in the port: KeptTab in arena/tab-state.ts has no openedBy, and nothing in the port names an assistant for a tab. docs/swan-layout-contracts.md section 4 point 9: "No call of this layout is offered to an agent, over MCP or otherwise." The plan's known differences, point 7: Swan Singer's helper program is not ported.

Building notes: Only once another area has given assistants tools in this layout. Then: 1. openedBy in KeptTab and on ArenaTab, passed by whatever opens a tab for an assistant (add, open, copy). 2. A worker(tab) signal from that area's desk; the bolt in arena-tab-row.component.ts and the words "opened by X" and "X is working here" in the tooltip, the All Tabs menu and running-rows.ts, which then groups by openedBy. 3. closeWhenDone(tab, needed), the minute's closeDone(idle 180 seconds) and closedByThemselves in arena-tabs.store.ts after ArenaTabs.swift, through the same closeIfDone as Close finished, with the setting as kept('arena.assistantTabsClose', true).

New port files: 

Changed port files: client/src/app/swan/arena/tab-state.ts, client/src/app/swan/arena/arena-tab.ts, client/src/app/swan/arena/arena-tabs.store.ts, client/src/app/swan/arena/arena-tab-row.component.ts, client/src/app/swan/arena/running-rows.ts

Cannot be the same: As the port stands, no assistant can open or work in a Swan tab, so there is nothing to show and nothing to close by itself. This piece is empty until that rule changes.

## Shared files

electron/swan/arena-page.js
electron/swan/page-calls.cjs
electron/swan/page-menus.cjs
electron/swan/swan-bridge.cjs
electron/swan/page-driver.cjs
electron/swan/ipc.cjs
electron/swan/preload.js
client/src/app/swan/contracts/arena-types.ts
client/src/app/swan/contracts/arena-calls.ts
client/src/app/swan/contracts/bridge.ts
client/src/app/swan/contracts/services.ts
client/src/app/swan/contracts/documents.ts
client/src/app/swan/contracts/core.ts
client/src/app/swan/arena/arena-tab.ts
client/src/app/swan/arena/arena-tabs.store.ts
client/src/app/swan/arena/arena-shared.ts
client/src/app/swan/arena/tab-state.ts
client/src/app/swan/arena/tab-fill.ts
client/src/app/swan/arena/tab-returns.ts
client/src/app/swan/arena/tab-settle.ts
client/src/app/swan/arena/tab-send.ts
client/src/app/swan/arena/arena-write.component.ts
client/src/app/swan/arena/arena-toolbar.component.ts
client/src/app/swan/arena/arena-tab-row.component.ts
client/src/app/swan/arena/arena.screen.ts
client/src/app/swan/arena/arena-notices.component.ts
client/src/app/swan/core/surfaces.ts
client/src/app/swan/core/try-texts.ts
client/src/app/swan/core/try-list.ts
client/src/app/swan/core/form-texts.ts
client/src/app/swan/core/form-problems.ts
client/src/app/swan/core/fillings.ts
docs/swan-layout-contracts.md
docs/27-Dec-2026-swan-singer-layout-plan.md
CHANGELOG.md

## Open questions of the mapper

- The port's plan (decision 4) fixes eight tabs, one Chrome tab each, and the contracts say the plan wins. Lifting the limit needs the owner's word and a change to the plan first. It is also not known how the one shared Chrome behaves with dozens of Arena tabs.
- Kept forms need the boxes of every open page read at each look, every 3 seconds. Here that is a call through Playwright for each tab while the layout holds Chrome's turn, so a chat is refused with `busy` more often. Is that pace wanted, or should only the front tab be read that often and the others when they are left?
- Should kept forms be files under {data}/swan/forms, one per tab as on the Mac (proposed here), or go into localStorage beside the drafts? Files need a new main-process part and a new bridge, which is a contract change for the lead.
- On the Mac a finished run that was not submitted is handed in by itself before New is pressed. In the port handing in is the operator's own button and names a cost in energy. Until that is decided, may New be pressed over such a run, or must the app refuse?
- The Mac had to make a covered page go on drawing, or menus and calendars opened late or not at all. Whether a Chrome tab that is not in front has the same trouble with the helper's waits, the surface menus and the calendar is not known; only a real run can tell.
- Who opened a tab, the bolt, the groups by assistant and tabs that close by themselves all need assistants to have tools in this layout, which the contracts forbid today (section 4 point 9). Is that rule to change in this round?
- Several pieces of this area and of other areas change electron/swan/arena-page.js, arena-tab.ts, arena-tabs.store.ts, tab-fill.ts and tab-returns.ts. The helper is a changed copy of the Mac's file from before the cut (1178 lines against 1532 now), so one builder should own carrying the helper over for all areas, not each area its own part.
- Test files are ignored by git in the port and live only on disk, so every builder has to say in the report which tests were written and where they lie.