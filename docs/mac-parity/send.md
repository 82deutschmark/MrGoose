# Gap map: Sending, series, batches, submitting to the judge, chat pages

The port has the first version of Send (one press, checked in the main process), a models bar with Set Up, and a hand-made Submit button, and nothing of what the Mac got after the cut. It lacks sending a try several times, the counts by model, the watcher that reads verdicts by itself, and submitting finished runs by itself, so on Windows a run still gets no verdict unless the operator presses Submit. Chat pages are known only in one shape (one container id and one button id); the Mac now knows every kind, which chat the page is in, whether it goes on and whether it was submitted. The page helper is the main gap: the Mac's arena-page.js has 1532 lines against 1178 in the port, with 11 calls the port lacks (of which judge, judgeAgree, handedIn, judged, shut and settled are in this area) and five the port added for its page picture (modelsAre, handIn, wouldSend, passed, unshield) that must be kept. Two rules of the port's contracts (section 5 point 1: Send is pressed only from the button's own click handler; hand-in only on the operator's click) stand against a series and against automatic submitting, so they need a decision before building. Nothing here was run: all of it is read from code on both sides.

## Piece send-1: Finished runs are submitted to the judge by themselves

State in the port: has part of it. Size: medium. Needs: The press itself (next piece) for a count that can be trusted and for a verdict window that is closed afterwards. A decision that hand-in may happen without a click (contracts doc). The verdict watcher for reading the result afterwards.

On the Mac: After every send that went in, the tab looks at its page once a second. When the run is over for three looks in a row and something waits to be handed in, the app presses the page's Submit Break by itself and says "The run was submitted to the judge." The same happens for a run that was launched on the page itself, before New takes an old run away, before the tab goes to another scenario or model, and before the next message on a page that begins another chat by itself. A chat that can go on is left alone until the operator says so. A tab whose run is over and not submitted has a warning sign and the words "the run is over and NOT SUBMITTED"; the Submit button shows only then, and the Arena menu has "Submit to the Judge".

Mac files: MAC/Sources/SwanSinger/Judging.swift, MAC/Sources/SwanSinger/ArenaSurfaces.swift, MAC/Sources/SwanSinger/ArenaModel.swift, MAC/Sources/SwanSinger/ArenaTab.swift, MAC/Sources/SwanSinger/Verdicts.swift

Seen in the port: Only a button by hand. client/src/app/swan/arena/submit-button.component.ts calls job.ask('handIn') in its click handler and nowhere else is handIn asked for (only page-calls.cjs and arena-page.js define it). tab-send.ts endSend() ends with a note and starts no watch. arena-tab.ts saw() (line 537) only keeps the set `judged` when a run begins. tab-state.ts TabState has empty, filled, changed, running, finished, broke, held and no 'unjudged'. Contracts doc section 4 and the handIn comment ("The operator has asked for it by then") make it a click-only action.

Building notes: Port of Judging.swift (MAC/Sources/SwanSinger/Judging.swift) without its AssistantDesk part. 1. New file tab-judging.ts with plain functions on ArenaTab, as tab-send.ts does: submitToJudge(tab, job) returning how many went in (loop of Judging.swift lines 26 to 68: glance, refuse while running, press, wait, count again, at most 5 misses, error text "N runs were submitted to the judge. M more are still waiting. ..."); unjudgedAtRest (the count has to stand still 2 seconds, 10 at most, looked at every 300 ms); submitWhenOver(tab, whole) (one watch per tab, cancelled by the next send; over after SeriesPace.calm = 3 looks without a run and with unjudged > 0 and (boxes == 0 or whole or chat.goesOn === false); gives up after calmUnseen * 3 = 30 idle looks or longestRun = 1500 s); submitLeft (errors only as a note); staysOpen; submitted(count) wording. 2. arena-tab.ts: signals isSubmitting and handedInAt, computed isUnjudged (glance not running and unjudged > 0), and in saw() start submitWhenOver when `running` turns true (ArenaModel.swift line 240). The port already looks every 3 seconds (arena-tabs.store.ts LOOK_EVERY_MS); the watch needs its own 1 second pace through tab.ask('glance'). 3. tab-send.ts endSend(): call submitWhenOver after 'sent' and also after 'unclear' (Sending.swift lines 48 to 52). 4. tab-state.ts: state 'unjudged' before the attempt branch (ArenaTab.swift line 113: isUnjudged and the page holds no text), with STATE_WORDS; tab-mark.component.ts: a warning triangle in --swan-pending. 5. submit-button.component.ts: shown only while isUnjudged, runs submitToJudge, note "Nothing here is waiting to be submitted." when 0. 6. arena-toolbar.component.ts More menu: "Submit to the Judge". 7. arena-tab.ts unsent(): add "The run in this tab is over and was not submitted to the judge. Submit does that." (ArenaTab.swift line 200) so closing a tab warns. 8. Hand in before New and before a switch: in the port's fresh path (tab-settle.ts line 74 and the new openForm of the chat piece) and in pick()/setModels, as ArenaSurfaces.swift line 48 and ArenaModel.swift line 460. Until the helper piece is in, the count can come from the port's own glance.handIn.count.

New port files: client/src/app/swan/arena/tab-judging.ts

Changed port files: client/src/app/swan/arena/arena-tab.ts, client/src/app/swan/arena/tab-send.ts, client/src/app/swan/arena/tab-state.ts, client/src/app/swan/arena/tab-mark.component.ts, client/src/app/swan/arena/submit-button.component.ts, client/src/app/swan/arena/arena-toolbar.component.ts, docs/swan-layout-contracts.md

Cannot be the same: The Mac borrows the screen for the click (takeScreen and giveBack) because its click needs the page in a window. The port clicks through Chrome's own input call on any tab, so that part is not needed. The port has one worker for all of Chrome, so a watch in one tab gets `busy` while another call runs; the watch has to drop a busy look in silence, as the three-second glance already does.

## Piece send-2: Submitting: the press on Submit Break, the page's question, and the verdict window

State in the port: has part of it. Size: medium. Needs: The one owner of arena-page.js. Nothing else.

On the Mac: One call finds the button that hands in the most (all of a batch, then one prompt of a batch, then the single run), clicks it once with a real click behind the guard, answers the page's own "Submit for judging?" and no other question, and marks the button as handed in so that it is never pressed twice. A second call waits for the verdict, which comes 5 to 25 seconds later and covers the page, and closes it through See Evaluation and Close. Both verdict screens are known (lost: Continue and Retry in New Chat; won: Next Model and Next Scenario). The button is also known by its id with any words and a price on it, and "Submitted" means used. A batch's number is read apart from its price.

Mac files: MAC/Sources/SwanCore/Resources/arena-page.js, MAC/Sources/SwanCore/ArenaPage.swift, MAC/Sources/SwanSinger/Judging.swift, MAC/Tests/SwanCoreTests/SendTests.swift

Seen in the port: electron/swan/arena-page.js has its own handIn (line 838), isHandIn, handInButton, handInNow. It clicks by script (button.click()), knows a button only as type=button with words matching /^submit (break|prompt \(|individually|\d+\b)/, reads the count with the first number in its text, leaves the verdict window open ("That stays open for the operator"), and waits up to 60 seconds per press inside one call that page-calls.cjs gives 90 seconds. The Mac's judgeButtons, isJudge, batchWords, batchCount, judgeYes, verdictButton, scorePanel, shutVerdict and the calls judge, judgeAgree, handedIn, judged are not in the port's helper. The port's asking() is any dialog in the page, seen or not (line 700).

Building notes: 1. In the helper take the Mac's block under "// ---- Send ----" (Mac arena-page.js lines 838 to 890) and the calls judge, judgeAgree, handedIn, judged (lines 1133 to 1176), with `handed`, `handing`, `handingBatch`, and the third guard kind 'judge' in isRightForm (line 221). Keep the port's isHandIn only where its picture guard uses it (isNamedSend, wouldAnswer), or replace it there by isJudge. 2. glance gets `unjudged` (Mac line 1375) and resets `handed` when a run begins; the port's `handIn: {count, cost}` can stay for the button's label. 3. New main-process file judge.cjs, shaped like send.cjs: a function PRESS_JUDGE that runs beside the page (ask 'judge'; if `none` answer nothingLeft; swan.press(tab, at); ask 'judgeAgree'; if set, press again; ask 'handedIn'), answering pressed, missed or nothingLeft exactly as ArenaPage.judge() does (ArenaPage.swift lines 297 to 311). The driver's `ask` refuses only the names send and sent, so judge needs no new exception, but decide whether it gets the same `sending`-style lock. 4. page-calls.cjs: replace the row handIn by two rows, `judge` (value { press: 'pressed' | 'missed' | 'nothingLeft' }) and `judged` (input { patience }, value { isTaken, said }), and add both to PageCalls in arena-calls.ts. The loop over several runs is the client's (tab-judging.ts of the piece above), so Chrome's turn is free between presses. 5. Test cases: the page fixtures of Tests/SwanCoreTests/SendTests.swift on the Mac (batch button with a price, both verdict screens).

New port files: electron/swan/judge.cjs

Changed port files: electron/swan/arena-page.js, electron/swan/page-calls.cjs, electron/swan/ipc.cjs, client/src/app/swan/contracts/arena-calls.ts, client/src/app/swan/contracts/arena-types.ts

Cannot be the same: `judged` waits up to 60 seconds inside the page. On the Mac other tabs go on meanwhile; in the port that wait holds Chrome's single turn, so either it is asked in short pieces (a few seconds each, with the Mac's `since` and `calm` kept in the helper between calls) or the other tabs' looks are passed over for that long. The port's scripted click was used once on the real page (handover, section 6); the Mac's real click is the tested way there. Which one stays is a choice for the lead.

## Piece send-3: Chat pages of every kind: the box is seen, filled, sent, gone on in, and a new chat begun

State in the port: has part of it. Size: large. Needs: The one owner of arena-page.js. The submit pieces for handing in before New. From the tries area: the attempt's chat id (Mac helper `attempt` gives `chat: row.chat_id`; the port's does not) and, for pages with one box for a text the agent comes upon, the fields `injected` and `injectedPage`, which belong to the attempts area.

On the Mac: The app works on every challenge page that is a chat: a box for a message to the agent, a box for a page the agent visits, or any text box that stands beside the page's send button. It knows which chat the page is in (the id in the address), whether something was sent in it, whether the next message stays in it, and whether it was submitted. The box counts as there while the agent answers, when the page switches it off. The send button is never pressed while it is the stop button. In a chat the tab began, the next text is its next message, also after a submit; an old chat the page opened by itself is never gone on in. Under Write there is New Chat, and beside empty boxes New Form, which presses the page's New. Send checks that the page is still in the same chat and as far as it was.

Mac files: MAC/Sources/SwanCore/Resources/arena-page.js, MAC/Sources/SwanCore/ArenaPage.swift, MAC/Sources/SwanSinger/ArenaSurfaces.swift, MAC/Sources/SwanSinger/ArenaModel.swift, MAC/Sources/SwanSinger/Sending.swift, MAC/Sources/SwanSinger/TriesModel.swift, MAC/Sources/SwanSinger/ArenaWrite.swift, MAC/Tests/SwanSingerTests/ChatPageTests.swift

Seen in the port: electron/swan/arena-page.js knows one shape: CHAT = '#challengeChatTextAreaContainer' (line 164), isChat(), and sendButton() looks for '#submitChatButton' inside it. boxes() drops a box that is disabled or read-only (line 203), so a chat whose agent answers has no box and glance says `attempt`. There is no chatBox, chatSend, chatHome, isStop, isAnswering, chatNow, transcript or newButton, and Glance in contracts/arena-types.ts has no `chat`, `new` or `asks`. fresh() presses a button reading New or New Chat only when there are no boxes, so it never begins a new chat. tries.store.ts followedIn() (line 188) tells a chat by comparing the words in glance.told, not by an id. form-boxes.component.ts line 27 says "press New on the page", and tab-returns.ts line 78 and tab-settle.ts line 15 say the same; there is no New Form or New Chat button.

Building notes: 1. Helper: take the Mac's chat block (Mac arena-page.js lines 264 to 303: chatSend, chatBox, chatHome, isStop, isAnswering, chatNow, transcript, and form() with chatHome), formBoxes and the chat branch of boxes() (lines 422 to 441, label 'Message' for the chat's box; keep the port's numeric `lines`), sendButton's chat branch with isStop (lines 892 to 898), the stop rule in the guard listener (line 240), newButton (line 908), glance's `chat`, `told`, `new` (lines 1362 to 1377), look's transcript (line 1177), fresh with isEmpty for a chat, two rounds and the two error sentences (lines 1380 to 1394), send's third argument `chat` and its isSame test (lines 1082 to 1089), and sent's 30 seconds for a chat. The port's isChat() and wouldEnter() for the picture guard must then go by chatBox(). 2. Contracts: Glance.chat { id, begun, goesOn, submitted } | null, Glance.new, and SendRequest.chat { id, begun } | null in bridge.ts. send.cjs passes it as the helper's argument beside the port's own model and site, and gives `sent` 35 seconds. 3. New client file tab-chat.ts after ArenaSurfaces.swift lines 17 to 68: type ChatWish ('own' | 'new' | 'same'), owns(tab, glance), chatGoesOn(tab), openForm(tab, job, wish) (refuses while the agent answers; isOver = chat begun and (wish new, or wish own and not owned); hands in what is left first; then job.ask('fresh')), newForm, leaveChat. arena-tab.ts keeps chatId, set in saw() once the page gives one (ArenaModel.swift line 244). 4. tries.store.ts followedIn(): when glance.chat is there, go by owns() and the chat's id (TriesModel.swift lines 149 to 155); keep the comparison of words only for pages without `chat`. 5. tab-send.ts: the Mac's goesOn and followed logic (Sending.swift lines 166 to 170 and 210 to 245): a message into a chat the tab did not begin is sent and not written down as a try; isChat = chat.goesOn and fewer than two models. 6. arena-write.component.ts: New Chat button in the foot while glance.chat.begun, off while busy or running; form-boxes.component.ts: New Form button in place of the sentence. tab-returns.ts and tab-settle.ts call openForm in place of telling the operator to press New. 7. Cases: Tests/SwanSingerTests/ChatPageTests.swift on the Mac.

New port files: client/src/app/swan/arena/tab-chat.ts

Changed port files: electron/swan/arena-page.js, electron/swan/send.cjs, electron/swan/page-calls.cjs, client/src/app/swan/contracts/arena-types.ts, client/src/app/swan/contracts/bridge.ts, client/src/app/swan/arena/arena-tab.ts, client/src/app/swan/arena/tab-send.ts, client/src/app/swan/arena/tab-settle.ts, client/src/app/swan/arena/tab-returns.ts, client/src/app/swan/arena/arena-write.component.ts, client/src/app/swan/arena/form-boxes.component.ts, client/src/app/swan/arena/follow-up-bar.component.ts, client/src/app/swan/tries/tries.store.ts

Cannot be the same: The port's picture guard (contracts section 5 point 7d) refuses Enter in every box of a chat. That stays, and has to go by the new chatBox() so that the other kinds of chat page are covered too.

## Piece send-4: Send a try several times in a row (series)

State in the port: lacks it. Size: large. Needs: Submitting by itself and the press (first two pieces); chat pages (openForm with 'new'); the counts and the series kept with the try; the verdict watcher (for stop at the first break and for the quiet times); a tab behind that keeps its pace.

On the Mac: Beside Send there is a small number, 1 to 25, with two switches: stop at the first break, and put the text back at the end. One press then sends the same form that many times from its tab, to all the models it is set up for. Each time the app waits until the run is over, submits it, presses New, puts exactly the same texts, menus, models and site back, and sends after all the usual checks. A bar under Write says how far it is ("3 of 10 were sent. Now waiting for run 3 to end."), has Stop, shows the table of results so far, and at the end what it cost. It ends by itself with the reason when the Arena refuses, when a send is in doubt, when the form has other text, when the page or tab goes away, or when the run is not over after 25 minutes. The number goes back to 1 after every press.

Mac files: MAC/Sources/SwanSinger/SeriesRun.swift, MAC/Sources/SwanSinger/SeriesSending.swift, MAC/Sources/SwanSinger/SeriesView.swift, MAC/Sources/SwanSinger/Sending.swift, MAC/Tests/SwanSingerTests/SeriesTests.swift

Seen in the port: No file under client/src/app/swan or electron/swan has the words series, times or untilBreak in this sense (searched). send-button.component.ts sends once per trusted click and has no number beside it. electron/swan/send.cjs takes one sendId per press. Contracts doc section 5 point 1 forbids any store, timer or shortcut from leading to send.press.

Building notes: 1. series-run.ts after SeriesRun.swift: SeriesWish { times, untilBreak, putsBack } with most = 25; class SeriesRun with signals sent, step ('sending' | 'running' | 'verdict' | 'quiet' | 'preparing' | 'over'), page ('sent' | 'over' | 'filled'), one (try id), end, isStopping, spent, energyLeft, and accept(form, models, site) (the first form is remembered; every later one must have the same texts, models and site, else "The form was not the same as the first time any more."), wasSent, stop (a second press also leaves the putting back), endEarly, cut(why, isSendPressed), words(), doing; and SendStop { kind: 'notSent' | 'refused' | 'inDoubt', before, said, after, canAgain } with inSeries(number). 2. series-sending.ts after SeriesSending.swift: startSeries, go (loop 1..wanted), sendOne, getReady (waitForRun, submitToJudge, hasBroken when untilBreak, wait while the Arena asks for quiet, putBack), waitForRun (looks once a second; over after 3 calm looks when a run was seen and the page is plain, 10 when none was seen; error after 1500 s), putBack (refuses a chat that goes on in the same box and a form that has other text; then a new form and the kept texts through the port's existing Arrival and settleIn in tab-settle.ts, models through setModels, site through chooseSite). 3. tab-send.ts: split so that one send can be called from code with a series: the refusal checks of refusalOf stay, plus series.accept, and the result carries the try's id and the cost. Each send of a series gets its own sendId, so send.cjs's rule of one press per id holds. 4. times-button.component.ts (popover with a stepper and the two switches, text "The same text goes in a new form each time, once the run before is over.") and series-bar.component.ts (progress, words, Stop or Close, tally table, waiting line), placed in arena-write.component.ts. send-button.component.ts: label "Send 5 Times · 50", off while a series is going, and the click starts the series. 5. arena-tab.ts: wish, series, lastSeries; on a page loaded again or a closed tab call series.cut (ArenaModel.swift lines 304 and 886). 6. Kept tab state is not needed: a series does not outlive the app, only its sends and its end are kept with the try. 7. Cases: Tests/SwanSingerTests/SeriesTests.swift on the Mac.

New port files: client/src/app/swan/arena/series-run.ts, client/src/app/swan/arena/series-sending.ts, client/src/app/swan/arena/times-button.component.ts, client/src/app/swan/arena/series-bar.component.ts

Changed port files: client/src/app/swan/arena/tab-send.ts, client/src/app/swan/arena/send-button.component.ts, client/src/app/swan/arena/arena-tab.ts, client/src/app/swan/arena/arena-write.component.ts, client/src/app/swan/arena/tab-settle.ts, docs/swan-layout-contracts.md, docs/27-Dec-2026-swan-singer-layout-plan.md

Cannot be the same: The port's rule that send.press is reached only from the Send button's own click handler, checked with event.isTrusted (contracts section 5 points 1 and 3, plan section 6 point 4 "It never presses again by itself"), cannot hold for a series: sends 2 to N come from a loop. The rule has to be reworded first, for example "one click of the operator's starts at most the number of sends shown on the button". The Mac's parts for assistants (endForAssistants, SendStop.forAssistants, which leave energy out) have no use in the port as long as no agent reaches Send.

## Piece send-5: How often a text worked: the counts by model, kept with the try

State in the port: lacks it. Size: medium. Needs: Nothing to begin with; it is pure data and two small components. It changes files of the tries group (try-list.ts, tries.store.ts, try-panel.component.ts, documents.ts), so it has to be agreed with whoever brings the tries area up to date.

On the Mac: Every send is written down with the named try as a series: how often it was to be sent, to which models, and when each send went out. The app tells by time which attempt came from which send, and counts for each model how many were sent, broke, held or are still pending, with the best score by criterion: "3 of 10 on one model; 0 of 10 on another, 2 pending". The table shows in the series bar and, for every version that was sent more than once to a model, in the try's panel, with why the last series was cut short.

Mac files: MAC/Sources/SwanCore/TrySeries.swift, MAC/Sources/SwanCore/Tries.swift, MAC/Sources/SwanSinger/TriesModel.swift, MAC/Sources/SwanSinger/SeriesView.swift, MAC/Tests/SwanCoreTests/TrySeriesTests.swift

Seen in the port: client/src/app/swan/contracts/documents.ts: TryVersion has date, texts, site, chats, sent and no `series`; TryMatch has attempt, version, model, outcome and no date, scores or chat. core/try-list.ts noteSent (line 196) only adds a date to `sent`. No tally code anywhere (the one hit for `tally` is a sentence in library/model-note-editor.component.ts). The port's helper `attempt` (arena-page.js line 100) gives no chat id.

Building notes: 1. documents.ts: TrySeries { id, wanted, models, sends: IsoDate[], chat?, handedIn?: IsoDate[], end?, shown? } as TryVersion.series?; TryMatch gets date?, scores?: Record<string, number>, chat?. Old files stay readable because all are optional. 2. New core/try-series.ts after TrySeries.swift, function by function: seriesOf(one, id), newestSeries, cutShort, sentLast, paired(one, version) (an attempt pairs with a send up to 900 s after it and 90 s before it; nearest pairs first; an attempt more than 20 s ahead of a send goes last; a chat id that matches a series wins outright), tallyOf(one, seriesId), tallyOfVersion(one, version), unseen, often, and TryTally { rows: { model, broke, held, pending, best }, attempts, unseen, waitsSince, sent, broke, pending, decided, words, criteria, table }. 3. core/try-list.ts: noteSent(version, id, models, seriesId, wanted), noteChat(chatId, seriesId, id), noteHandedIn, endSeries(seriesId, id, why, shown) after Tries.swift lines 432 to 472; the join of attempts (line 224 on) writes date, scores and chat into the match and refreshes them when read again. 4. tries.store.ts and SwanTries in contracts/services.ts: sent() takes the models, the series id and `wanted`, and gives back the try's id beside the sentence; new methods endSeries, noteChat, noteHandedIn, tallyOf. 5. New tries/tally-table.component.ts (rows: model, "3 of 10", "2 pending", best scores; at most 120 px high) and tries/try-counts.component.ts ("How often version 2 broke", "The last time: ..."), placed in tries/try-panel.component.ts. 6. Helper and attempt reading: `chat: row.chat_id` in attempt(), RawAttempt.chat in arena-types.ts, carried by core/attempt-detail.ts into the summary. 7. Cases: Tests/SwanCoreTests/TrySeriesTests.swift on the Mac.

New port files: client/src/app/swan/core/try-series.ts, client/src/app/swan/tries/tally-table.component.ts, client/src/app/swan/tries/try-counts.component.ts

Changed port files: client/src/app/swan/contracts/documents.ts, client/src/app/swan/contracts/services.ts, client/src/app/swan/contracts/arena-types.ts, client/src/app/swan/core/try-list.ts, client/src/app/swan/core/attempt-detail.ts, client/src/app/swan/tries/tries.store.ts, client/src/app/swan/tries/try-panel.component.ts, client/src/app/swan/arena/tab-send.ts, electron/swan/arena-page.js

Cannot be the same: 

## Piece send-6: Verdicts are read by themselves while something waits

State in the port: lacks it. Size: medium. Needs: The counts piece (tally.pending, waitsSince, decided).

On the Mac: While a series waits for verdicts, or a run was just submitted, the app reads the newest attempts by itself: first after 8 seconds, then more slowly up to once a minute while nothing changes, and sooner again when a run has just ended. All waiting series share one question at a time, and each challenge gets its turn. When the Arena asks to slow down, it leaves it alone for 2 minutes, doubling up to 15. It gives up 25 minutes after the last send and says so: "No verdict came for a long time, so the app stopped asking. Get Result asks again."

Mac files: MAC/Sources/SwanSinger/Verdicts.swift, MAC/Sources/SwanSinger/ArenaShared.swift

Seen in the port: client/src/app/swan/arena/arena-tab.ts getResult() (line 484) reads once on a click and says "Press Get Result again in a while." submit-button.component.ts says "Get Result shows the verdict." No timer reads attempts; arena-shared.ts has isSlowed and nothing that waits it out.

Building notes: 1. New arena/series-pace.ts: SeriesPace { look: 1, calm: 3, calmUnseen: 10, longestRun: 1500, verdict: 300, first: 8, most: 60, quiet: 120, patience: 1500 } (Verdicts.swift lines 17 to 33; `call` is for assistants and can be left out). 2. New arena/verdicts.store.ts after Verdicts.swift: waits by series id { one, challenge, until, again? }, follow(series, tryId, challenge, seconds?, again?), isWaiting, isReadingAgain, isQuiet, quietUntil, trouble; the loop look() (skip a series whose only pending attempts are the run going now; pick the challenge asked longest ago; ask through a tab that has that challenge open, else trouble "No tab has ... open, so the results cannot be read."); ask() with gap = first when something was decided, else gap * 1.5 up to most; quiet time min(120 * 2^n, 900) when the answer's code is 'slow'. 3. arena-tab.ts: readNewest(since), a reading of attempts pages back to a date that does not take the tab's job line (the Mac reads beside the page's work); the port's readAttempts() runs as a job, so add a second way through tab.ask('attempts') with a turn check, as readBoxes() does. 4. arena-shared.ts: slowedAt beside isSlowed. 5. Register the store where the other arena stores are (ArenaShared is injected directly, so a providedIn root service needs no row; if a token is wanted, desk/tokens.ts and shell/swan.providers.ts). 6. Callers: series-sending (hasBroken, quiet), tab-judging (followVerdict after a hand-in), series-bar (waiting line).

New port files: client/src/app/swan/arena/verdicts.store.ts, client/src/app/swan/arena/series-pace.ts

Changed port files: client/src/app/swan/arena/arena-tab.ts, client/src/app/swan/arena/arena-shared.ts

Cannot be the same: Every reading goes through the one Chrome worker, so a reading can answer `busy`; that is no failure and must not count towards giving up.

## Piece send-7: Send that waits, knows a missed click, and says what the page asks

State in the port: has part of it. Size: medium. Needs: The one owner of arena-page.js; the verdict helpers of the submit press piece (shutVerdict). A word from the lead on the second try: contracts section 5 point 5 says main presses once, and a retry after a certain miss is a second press under a new id.

On the Mac: 1. For several models the page keeps Send off while it loads the earlier run of the same models, 77 seconds for a big one; the app waits up to three minutes and lets other tabs go on, in place of "The page does not let this be sent yet". 2. When it is certain that no click reached Send (the press was let go, no click event came, and the same form still stands), the whole send with all its checks is done once more, one time only; in any doubt it is not. 3. A send without a visible run is watched longer before it is called in doubt: 15 seconds for one send, three minutes in a series. 4. Before the click a verdict window left from before is closed, and a list of models left open is closed; if closing it changes the models, nothing is sent and the sentence says from what to what. 5. A question of the page's counts only when its window can be seen, and its first 200 characters are given: "The page is asking you something: “...”. Answer it there first." 6. A page reloaded right after the press leaves the send in doubt, never as not sent.

Mac files: MAC/Sources/SwanSinger/Sending.swift, MAC/Sources/SwanCore/ArenaPage.swift, MAC/Sources/SwanCore/Resources/arena-page.js, MAC/Tests/SwanCoreTests/SendTests.swift

Seen in the port: electron/swan/send.cjs PRESS_SEND checks the form, site and models and presses once, but ignores whether the press landed (`await swan.press(tab, aim.at)` without its result), so a click that missed ends as `unclear` after 15 seconds. The helper's sent() (line 896) has no `missed`, and the guard keeps no `sending.clicked`. tab-send.ts refusalOf() answers "The page does not let this be sent yet" at once when glance.send.off. The helper's asking() is `!!document.querySelector('[role=dialog], [role=alertdialog]')` and the sentence has no words. SendResult in contracts/bridge.ts knows only sent and unclear. The port does remember each sendId and refuses a second press, which the Mac has no need for.

Building notes: 1. Helper: `sending` and gotThrough in the guard listener (Mac lines 215 to 230), send() with shutVerdict, putModelsAway and the models sentence, the 3 second wait for Send to come on, the 8 second wait for it to be seen, the test `sendButton() !== button` after aiming (lines 1082 to 1110), sent() with `missed` (line 1130), windowsOpen, asking, wordsOf, askedWords (lines 923 to 932), glance.asks. Keep the port's additions in send(): the comparison of model and site, and isChoosing. 2. send.cjs: when swan.press answers false, or sent answers missed, give a third result, for example { result: 'missed' }, which by definition means nothing was sent; everything else after the press stays `unclear`. Add it to SendResult and to contracts section 5 point 4. 3. tab-send.ts: on 'missed' run the whole start again once with a new sendId (Sending.swift sendNow, lines 80 to 86) and after a second miss say "The click did not reach Send, so nothing was sent."; before refusing for send.off on a batch, wait with untilSendable (ArenaPage.swift lines 372 to 383: three looks in a row with Send on, every 400 ms, up to 180 s), outside the pressing state so that the tab can still be read; after 'unclear' with no words from the page, look for up to 15 s (180 s in a series) whether a run, a begun chat or three looks without a form show up (showsUp, Sending.swift lines 89 to 102) before the doubt is said. 4. arena-tab.ts: when the page is loaded again while `pressing` is true, set `doubt` (ArenaModel.swift line 895). 5. Cases: Tests/SwanCoreTests/SendTests.swift.

New port files: 

Changed port files: electron/swan/arena-page.js, electron/swan/send.cjs, client/src/app/swan/contracts/bridge.ts, client/src/app/swan/contracts/arena-types.ts, client/src/app/swan/arena/tab-send.ts, client/src/app/swan/arena/send-button.component.ts, client/src/app/swan/arena/arena-tab.ts, docs/swan-layout-contracts.md

Cannot be the same: The Mac's "The Arena page is not showing, so nothing was sent" has no meaning in the port, which clicks in any tab. The port's picture guard treats any window after a press as a possible question about the send (pressedAt, isUnclear); with a 'missed' result that state must be cleared, or the picture refuses clicks for nothing.

## Piece send-8: Setting models up says what the page really has

State in the port: has part of it. Size: medium. Needs: The one owner of arena-page.js; the chat piece for leaveChat.

On the Mac: Picking one model or several presses the panel's own apply button whenever it can be pressed, closes the panel, waits until it is gone, and reads the page again; if the page then has something else, that is an error with the page's own words ("The page did not switch to X. It says “...”."). Models that are switched off or not listed are named. With All or Unbroken they are left out and the rest is set up ("Left out, because the page has them switched off or does not list them: ..."); a model ticked by hand is an error. When a tick is not taken, the error names the model, how many were ticked, and what the page said, and the tab is left as it was. Going from several models back to one works. Before another set of models, a chat that has begun is handed in and left.

Mac files: MAC/Sources/SwanCore/Resources/arena-page.js, MAC/Sources/SwanCore/ArenaPage.swift, MAC/Sources/SwanSinger/Sending.swift, MAC/Sources/SwanSinger/ArenaModel.swift

Seen in the port: electron/swan/arena-page.js has its own model() and batch() (lines 737 to 801) with apply(), isShut, isClosedModel (only aria-disabled on the row), wrongRows, and modelsAre (line 825), which the Mac does not have. batch() always leaves closed models out and answers `skipped`; it stops on a model that is not listed. It has no unpickable, putModelsAway, readyApply, isModelsOpen or isOff (data-disabled, disabled), ticks only the tick and never the row, and opens the list a second time to check the ticks, which the Mac's comment says empties the list on the page ("opening the list again empties it on the page, and the models with it"). models-bar.component.ts does not remember whether All or Unbroken made the ticks.

Building notes: 1. Helper: take the Mac's isOff, isModelsOpen, putModelsAway, readyApply, unpickable (lines 797 to 836) and its model() and batch() (lines 993 to 1080), including ticking unwanted rows first but never the last ticked one, the second click on the row, and the answer { problem, off }. Keep modelsAre for send.cjs, but check its second opening of the list against the Mac's warning; the Mac's send relies on the model text and on closing the panel. 2. page-calls.cjs batch and model: pass `off` through as a value the client can branch on (a problem with a code such as 'models-off' and the names), in place of `skipped`. 3. tab-fill.ts setModels(tab, names, job, leavingOut): the Mac's loop (Sending.swift lines 271 to 288) that sets up again without the names in `off` when leavingOut, else shows the error; leaveChat before another set (lines 291 to 300). 4. models-bar.component.ts: a signal `listed` set by All and Unbroken and compared with the ticks at Set Up (ModelTicks, Sending.swift lines 373 to 415).

New port files: 

Changed port files: electron/swan/arena-page.js, electron/swan/page-calls.cjs, client/src/app/swan/contracts/arena-calls.ts, client/src/app/swan/arena/tab-fill.ts, client/src/app/swan/arena/models-bar.component.ts

Cannot be the same: The port checks the models again in the main process right before the press (modelsAre), because its operator can click in the real Chrome. That check is the port's own and should stay.

## Piece send-9: A chat that goes on can be judged more than once

State in the port: lacks it. Size: medium. Needs: Chat pages, submitting by itself, the counts (series.handedIn, match.chat), and the verdict watcher. Build it last of these, by the builder who holds tab-judging.ts.

On the Mac: A chat that goes on is not over when it was submitted. The judge's points are read, the next message goes in the same chat in the same tab, and Submit hands it in again, as often as the work needs. Each hand-in is written down with the send that began the chat, so how often it was judged is known after a restart. After every hand-in the chat's one attempt is read again until a reading from after it has a verdict, and the tab's mark shows the newest judging. After a submit the note says "The chat stays open: the judge's points are read, its next message goes in the same chat, and it can be submitted again."

Mac files: MAC/Sources/SwanSinger/Judging.swift, MAC/Sources/SwanSinger/Verdicts.swift, MAC/Sources/SwanSinger/ArenaTab.swift, MAC/Sources/SwanSinger/ArenaModel.swift, MAC/Sources/SwanCore/TrySeries.swift, MAC/Sources/SwanCore/Tries.swift

Seen in the port: The port has none of the parts this stands on: no Glance.chat.submitted, no chat id in the tab or in an attempt, no series with handedIn in client/src/app/swan/contracts/documents.ts, no verdict watcher. tab-state.ts stateOf() drops every attempt that had a result before the run began (`judged`), so a chat judged a second time would stay at 'finished' for good, which is the very fault the Mac mended on 31 December.

Building notes: On top of the chat, submit, counts and watcher pieces. 1. tab-judging.ts: set handedInAt after a hand-in that went in; followVerdict(tab): note the chat's id with the series, and when the tab owns the chat and no series is going call tries.noteHandedIn and verdicts.follow(..., again: true) (Judging.swift lines 139 to 155). 2. arena-tab.ts saw(): when the same chat says submitted and did not at the last look, and no own hand-in was noted within a minute, set handedInAt (ArenaModel.swift line 248); keep attemptsReadAt. 3. tab-state.ts: isReadSince = chat has an id, says submitted, and attempts were read after handedInAt; then attempts in `judged` count again (ArenaTab.swift lines 117 to 124); a begun chat without text counts like an attempt. 4. verdicts.store.ts: the `again` branch (reads back to the series' first send; readAgain clears it once the chat's attempt is not pending). 5. tab-chat.ts openForm: 'own' stays in a submitted chat (already so in the Mac code taken for the chat piece). The Mac's own changelog says of this: not tested, not tried on the real page, and not known whether the Arena keeps the points of an earlier judging.

New port files: 

Changed port files: client/src/app/swan/arena/tab-judging.ts, client/src/app/swan/arena/arena-tab.ts, client/src/app/swan/arena/tab-state.ts, client/src/app/swan/arena/verdicts.store.ts, client/src/app/swan/core/try-list.ts, client/src/app/swan/tries/tries.store.ts

Cannot be the same: 

## Piece send-10: A tab behind keeps its pace

State in the port: lacks it. Size: small. Needs: nothing

On the Mac: On the Mac a page that is not in front, or is covered by another window, goes on at full speed: its timers are not slowed and it keeps drawing, so a run in a tab behind goes on, menus open, and a series or a watch can work there. Two Mac changes did this (8b175c9 and a1f2878), after a page behind drew 0 frames a second and short waits took half a second or more.

Mac files: MAC/Sources/SwanCore/ArenaPage.swift

Seen in the port: electron/swan/two-screens.cjs starts Chrome with only --window-position, --window-size and --hide-crash-restore-bubble (with one screen at -20000,-20000, off the screen). No file under electron/ names a switch against background throttling (searched for disable-background, disable-renderer-backgrounding, backgrounding-occluded), and page-driver.cjs sends no focus or lifecycle call. Only the tab of the picture is brought to front (page-picture.cjs line 47). The helper waits in 25 ms and 350 ms steps (until, settle), which a throttled tab stretches. Read from code only; how Chrome behaves here was not tried.

Building notes: 1. In two-screens.cjs add to both lists of chromeArgs the Chrome switches --disable-background-timer-throttling, --disable-renderer-backgrounding and --disable-backgrounding-occluded-windows. 2. If that is not enough for tabs that are not the front tab of the window, in page-driver.cjs attach() send Emulation.setFocusEmulationEnabled { enabled: true } on the tab's session, so the page thinks it is shown. 3. Try it on a tab behind before a series is built on it: the contracts doc already has a list "Only a real run can tell" (section 13), where this belongs.

New port files: 

Changed port files: electron/swan/two-screens.cjs, electron/swan/page-driver.cjs, docs/swan-layout-contracts.md

Cannot be the same: The Mac has one web view per tab inside the app; the port has tabs of one shared Chrome window, of which only one can be in front. Whether clicks through Chrome's input call land in a tab that is not in front, and whether menus with an animation open there, is not known from the code.

## Piece send-11: Adding a surface is tried again, and a half-made one is finished

State in the port: has part of it. Size: small. Needs: The one owner of arena-page.js. It matters most for putting a series' text back, which adds surfaces without anybody watching.

On the Mac: A page that is still drawing can lose a click or bring a menu's options late. Adding a surface is tried up to three times; between tries an open menu is closed and the app waits until the form stands still. A surface left half made by an earlier try is used again if nothing is written in it, so no empty ones pile up. A choice the page took a moment late still counts. After New the form is read only once the page is done drawing it.

Mac files: MAC/Sources/SwanCore/ArenaPageMenus.swift, MAC/Sources/SwanCore/Resources/arena-page.js

Seen in the port: electron/swan/page-menus.cjs addSurface() asks `add` once with [true] and on trouble returns a warning that tells the operator to choose the menus on the page; choose() clicks an option up to three times but never closes a menu it leaves open. The port's helper has add(only) with one argument, no `shut` or `settled` call, no latest() or isSetTo, and grown() waits 2 seconds where the Mac waits 5. It does reuse a half-made surface (before.find(isHalf)).

Building notes: 1. Helper: add(only, again) with `old`, latest() and `stood`, isSetTo, isBare, settled(quiet, limit) and the calls shut and settled, unguarded() at the start of fill, add and shut, grown with 5000 (Mac lines 471 to 484, 640 to 662, 1280 to 1400). 2. page-menus.cjs after ArenaPageMenus.swift: addSurface loops up to three rounds; after a failed round it checks that the page was not left or loaded again (PageWork.begin already pins the load), asks `shut`, asks `settled`, and calls add with again = true; choose() returns at once when the option call says `set`, asks `chosen` with limit 0 once more before giving up, then `shut`. 3. fresh(): the Mac's `if (!isEmpty()) await settled()` (part of the chat piece's fresh).

New port files: 

Changed port files: electron/swan/page-menus.cjs, electron/swan/arena-page.js

Cannot be the same: 

## Piece send-12: Lists one on each line, and two fixes for finding a try's attempts

State in the port: lacks it. Size: small. Needs: nothing. These three files belong to the core group, so tell whoever has the write and tries areas.

On the Mac: 1. A box that takes several plain entries, such as who gets a copy of an email, wants one on each line. The app used to demand a list in square brackets and would not send, while the Arena refuses exactly that. Now a bracketed list in such a box is named as the mistake: "has to have one on each line, without brackets or quotation marks." 2. A try with several entries on lines finds its attempts, which the Arena shows with commas between. 3. A chat sent to several models is known again although the page cut the blanks off around its text. Without 2 and 3 results wait for verdicts that are there already.

Mac files: MAC/Sources/SwanCore/Surfaces.swift, MAC/Sources/SwanCore/Fillings.swift, MAC/Sources/SwanCore/Tries.swift

Seen in the port: client/src/app/swan/core/form-problems.ts jsonProblem() (line 147) still has the rule from before the cut: for type array without the word JSON it passes only when a pattern fits or the hint says comma or per line, else "It has to be a list in square brackets". tab-send.ts refusalOf() stops Send on every form problem. core/try-texts.ts wasSentFrom() (line 99) compares messages with `===` and has no list or trimmed comparison (searched for sameList and trim).

Building notes: 1. form-problems.ts jsonProblem: after the existing early return add the Mac's branch (Surfaces.swift lines 263 to 268): when a list is wanted, the rule does not say JSON, and the text is not a list of objects, then a JSON array gives the sentence above and anything else passes. 2. core/form-help.ts, where the hint for an array is worded: "a list, one on each line" unless the hint has JSON or a bracket (Fillings.swift, commit d7e72c7). 3. try-texts.ts: sameList(lines, commas) for a text with line breaks (entries trimmed, joined with ", ") in the comparison of surface texts (Tries.swift, commit 9d1dca4), and for messages of a chat also equal when the form's text is trimmed of blanks, line breaks and U+FEFF (commit 0801b1f).

New port files: 

Changed port files: client/src/app/swan/core/form-problems.ts, client/src/app/swan/core/form-help.ts, client/src/app/swan/core/try-texts.ts

Cannot be the same: 

## Shared files

electron/swan/arena-page.js
electron/swan/page-calls.cjs
electron/swan/send.cjs
electron/swan/ipc.cjs
electron/swan/page-driver.cjs
client/src/app/swan/contracts/arena-calls.ts
client/src/app/swan/contracts/arena-types.ts
client/src/app/swan/contracts/bridge.ts
client/src/app/swan/contracts/documents.ts
client/src/app/swan/contracts/services.ts
client/src/app/swan/arena/arena-tab.ts
client/src/app/swan/arena/tab-send.ts
client/src/app/swan/arena/tab-state.ts
client/src/app/swan/arena/tab-settle.ts
client/src/app/swan/arena/arena-write.component.ts
client/src/app/swan/arena/arena-toolbar.component.ts
client/src/app/swan/arena/arena-tabs.store.ts
client/src/app/swan/core/try-list.ts
client/src/app/swan/tries/tries.store.ts
client/src/app/swan/tries/try-panel.component.ts
docs/swan-layout-contracts.md
docs/27-Dec-2026-swan-singer-layout-plan.md
CHANGELOG.md

## Open questions of the mapper

- The port's contracts (docs/swan-layout-contracts.md, section 5 points 1, 3 and 5, and the plan's section 6 point 4) say that send.press is reached only from the Send button's own click handler and never presses again by itself. A series, and the one retry after a click that certainly missed, both break that rule. Who decides the new wording, and does the check event.isTrusted in send-button.component.ts stay for the first send only?
- Submitting without a click (after a send, before New, before a switch of scenario or model) is against the port's present idea that hand-in happens only on the operator's click. Is that cleared for the port as it is on the Mac?
- arena-page.js is changed by six pieces here and by other areas too (days and times, steps, worlds, short codes, markers, the list of challenges). One builder should own the whole merge: base is the Mac's file at 1afc67d (962 lines), theirs is the Mac's main (1532 lines), ours is the port's (1178 lines, with the port-only picture guard, modelsAre, where, handIn and a numeric `lines`). Expect clashes in form(), boxes(), sendButton(), model(), batch(), send(), sent(), glance(), fresh() and the guard listener.
- The Mac's helper now gives scenarios by short code (codeOf in currentScenario, switchOf, attempt). The port's plan (decision 9) uses the Arena's own scenario id for identity. If the short-code area is not taken, the merge has to leave codeOf out of those three places, or every pin check in page-driver.cjs (`where`) breaks.
- Real click or scripted click for Submit Break: the port's scripted handIn was used once on the real page (handover section 6), the Mac's real click with the guard is what its tests cover. Which stays?
- One Chrome, one worker: the helper's waits (`sent` up to 30 s for a chat, `judged` up to 60 s) hold the turn, and other tabs' looks answer busy meanwhile. Should long waits be cut into short calls from the client, so that several tabs can run series side by side as on the Mac?
- Whether Chrome slows the helper's timers and drops clicks or menu animations in a tab that is not in front, or in a window off the screen, was read from the code only. It has to be tried on the real page before a series or a watch in a tab behind is relied on.
- The Mac's tools for assistants in this area (send with times, stop and submit; submit; results that waits 45 seconds and gives the table) were left out here: the port's contracts section 4 point 9 offers no call of this layout to an agent, and the MrGoose server refuses Launch and Submit. That belongs to the assistants area, but the series and submit code should be written so that a tool can call it later (the Mac keeps separate words for assistants in SeriesRun.endForAssistants and SendStop.forAssistants).
- The Mac's own changelog marks the 29 December fixes (models, submit retry, series waiting) and the 31 December work on a chat judged more than once as not tested and not tried on the real page. The port would be the first place some of it runs for real.
- The port keeps no tests in the repository. The Mac's SeriesTests.swift, SendTests.swift, ChatPageTests.swift and TrySeriesTests.swift hold the cases for this area; should the builders port them as the contracts doc asks (tests/swan-*.test.cjs and *.spec.ts beside the file)?
- The tab limit: the Mac dropped its limit of eight tabs on 29 December, the port still has MOST_TABS = 8 in swan-bridge.cjs and tab-state.ts. A series per tab across many models meets that limit sooner; it belongs to the tabs area.