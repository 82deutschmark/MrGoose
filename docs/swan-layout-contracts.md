# Swan layout: who builds what, and the rules between the parts

Author: Claude Opus 5.6
Date: 27-Dec-2026

The types are in `client/src/app/swan/contracts/`. Import them with `import type { ... } from '../contracts'`. They hold no code. This page says who implements each, and the rules a type cannot say. The plan is `27-Dec-2026-swan-singer-layout-plan.md`; where the two disagree, the plan wins.

## 1. Who implements what

The five builders of the shared pieces. The split is my reading of the plan; the lead can give two rows to one builder.

1. Desktop: `electron/swan/` (`layout.cjs`, `preload.js`, `ipc.cjs`, `swan-bridge.cjs`, `input-guard.cjs`, `send.cjs`, `documents.cjs`). Contracts: `bridge.ts` without its parts `models`, `pictures` and `compare`, `arena-calls.ts`, `documents.ts`. The preload has the lines of all parts from the start.
2. Backend: `backend/SwanEndpoints.cs`, `backend/Services/Swan/`. Contract: `backend.ts`.
3. Shell and kit: `client/src/app/swan/shell/`, `kit/`. Contracts: `kit.ts`, `routes.ts`, and `SwanShell` in `services.ts`.
4. Desk and core: `client/src/app/swan/desk/`, `core/`. Contracts: `desk.ts`, `core.ts`, `SwanBackend` in `backend.ts`, and `desk/tokens.ts` after `SwanTokens` in `services.ts`. `desk/tokens.ts` and `desk/screens.ts` come first, because the shell imports them.
5. Engine: `client/src/app/swan/engine/`, `client/public/engine/dash-worker.js`. Contract: `engine.ts`.

The screen builders, by the plan's groups. A folder named twice is shared by file, as given in `routes.ts` and `services.ts`.

1. 4a: `arena/` without the brief and the attempts. `SwanArena`, the page picture, Send.
2. 4b: `arena/arena-brief.component.ts`, `arena/arena-attempts.component.ts`, `tries/`, `sites/`, `results/`. `SwanTries`, `SwanSites`. The editor of a site is here too, and the Library places it.
3. 4c: `transform/`, `mix/`, `tone/`, `board/`.
4. 4d: `scripts/`, `tags/`.
5. 4e: `tape/`, `markers/`. `SwanMarkers`.
6. 4f: `dossier/`, `notes/`, `library/`, `past/`. `SwanPast`, `SwanDossier`, `SwanLibrary`.
7. 4g: `chat/` with the Ask a Model drawer, `models/`, `set-up/`, `compare/`. `SwanModels`, `SwanChat`, `SwanCompare`. In `electron/swan/` also `models.cjs`, `claude-plain.cjs`, `pictures.cjs`, `compare-window.cjs` and `compare-preload.js`, after `ModelsBridge`, `PicturesBridge`, `CompareBridge` and `CompareWindowApi` in `bridge.ts`. This group goes before the others, because Dossier, Scripts and the drawer ask models.

`arena-types.ts`, `documents.ts`, `result.ts` and the first half of `models.ts` are shapes only. Nobody implements them. A change to any contract goes through the lead. Where a map gives another file or class name, the names here count.

## 2. Answers

1. A call that can fail gives `Answer<Value>`: the value, or `{ problem: sentence, code? }`. It never rejects. Test with `'problem' in answer`.
2. The sentence is shown as it is. Use Swan's own wording where the maps give it.
3. Branch on `code`, never on the words.
4. A change that went in only partly is a value with `warning`, because the screen still needs the new form.

## 3. Layout and start

1. `layout.get` and `layout.set` always answer. Every other call gives `{ problem: "The Swan Singer layout is off.", code: "off" }` while it is off. Main checks this at each call, not only when the preload is made.
2. `main.ts` decides before it starts anything. With `window.mrgooseSwanCompare` it calls `startSwan('compare')`. Else it waits for `layout.get`, and with `swan: true` it calls `startSwan('layout')`. In every other case, a missing bridge and a problem included, it starts `App` as today. `startSwan` comes from `swan/shell/start.ts` by a dynamic import. When the layout's files cannot be loaded, `App` starts instead; when they load and the start fails, `shell/start-failed.ts` offers "Use the Standard Layout". So the stores of the standard layout do not run beside this one, and nothing of `swan/` reaches the first bundle, which has only about 64 kB left before the build fails (section 9).
3. After `layout.set` the page calls `location.reload()`. The Desk saves first; when something cannot be saved the shell asks whether to stay or to leave anyway. `layout.set` refuses to turn the layout on while a chat or the Cockpit is answering, because the reload would leave that answer without anybody to end it. Turning it off is never refused. The shell's own menu, a `swan-menu` at the top of the sidebar, stands in for the Mac's menu bar: "Past Submissions…" (`SwanPast.openList`, Ctrl+Shift+O), "Check Evidence File…" (`SwanCompare.checkEvidence`), "Set Up Swan Singer…" (`SwanShell.openPanel`), a divider, "Use the Standard Layout" (`SwanShell.leaveLayout`). The last one is new wording; the Mac has no such thing.
4. There is no router here. `SwanDesk.screen` says which screen shows. The shell loads it with `SCREEN_LOADERS`.
5. Everything of the layout is registered in two files, and nothing asks whether a part is there:
   5a. `shell/registered.ts`: `SCREEN_LOADERS` (fourteen screens and Set Up; Compare is a screen here as well as a window, as the operator asked), `SHELL_PARTS` (chat rows, model card, stuck bar) and `WINDOW_LOADERS` (Compare), after `RegisteredFile` in `routes.ts`.
   5b. `shell/swan.providers.ts`: `SWAN_PROVIDERS` and `TAKERS`, after `SwanTokens` in `services.ts`.
6. A new screen or part gets one row in each file it belongs to. The screens are loaded lazily, so none of them reaches the first bundle.
7. A component of another folder that you place (`SharedParts`) you import as named.
8. All rows are there since 27-Dec-2026, and the `Partial` is gone. A missing row is a compiler error.
9. In the main process `ipc.cjs` has a list of parts, one line each. A part is a file that exports `register(context)`. Each line loads its own part, so one that fails takes no other with it. A call whose part is not registered answers with a problem.
10. `context` has:
   10a. `handle(part, name, action)`: checks the sender and the layout, turns a thrown error into a problem.
   10b. `emit(part, event, value)`: to the main window.
   10c. `folder`: `{data}/swan`. `window()`: the main window or null. `whenOff(listener)`: the layout was turned off, or the main window closed or loaded again.
   10d. `claude`, `playwright`, `turns`: the existing bridges, and `saveText(request, ownerWindow)` from `documents.cjs`.
   10e. `pinned(challenge, run)`: holds the existing bridge's reads and writes to that challenge. It does not take Chrome's turn.
   10f. `beforeQuit(listener)`: the app waits for the listener's promise before it quits, ten seconds at most. `files`: the dialogs and the paths the operator picked.
   10g. For a sentence the operator should see, throw `fail(sentence, code)` from `problem.cjs`. Any other error is shown as "That did not work. Try it again."
11. Channels: `swan:{part}:{name}`, with the arguments of the contract in the same order, such as `swan:documents:write`. Events: the listener's name without "on" and with a small first letter, such as `swan:page:state`, `swan:models:part`. `swan:closing:flush` is answered with `swan:closing:flushed` once the listener's promise is done. `dropped` turns the File into a path in the preload with `webUtils.getPathForFile`. The Compare window has `swan-compare:take`, `swan-compare:content`, `swan-compare:saveEvidence` and `swan-compare:showInFolder`, which `compare-window.cjs` answers itself, for that window's main frame only.
12. `preload.js` is registered for the session of the main window, and other windows may share that session. So it exposes nothing unless the window was made with the argument `--mrgoose-swan`, which only the main window gets. `ipc.cjs` checks the sender as well.
13. The Compare window has a session of its own, `partition: 'mrgoose-compare'`, without a name that begins with "persist:". It loads the same address as the main window. So it gets neither the second preload nor the backend's token.

## 4. Calls to the Arena page

1. Every call names a tab and a challenge, and a scenario where `ScenarioPin` stands. Main keeps the pin for the whole call with the existing `pinned` and `ChromeTurns`.
2. Before the work and again after it, main compares the pin with the page. Another challenge, or another scenario than a `ScenarioPin` names, gives `moved`, and nothing is changed. The exception is `open`, whose scenario is the one to go to.
3. One Chrome, one worker. When Chrome is taken, the call answers at once with `busy` and the sentence "A chat is working in the browser right now." It does not wait and is not tried again by itself. The three-second `glance` drops a `busy` answer in silence.
4. The tab is found by its Swan id, never by its place in Chrome's row, because places shift when a tab closes.
5. Real clicks (menus, options, landing) stay inside main. The client sees only the finished call.
6. `slow` means the Arena asked to slow down. After it nothing is read by itself in any tab until a button's own reading works.
7. `PageState.load` goes up at each load of the page. A result that began under an older number is thrown away.
8. `send` and `sent` of `arena-page.js` are not in `PageCalls`. `swan-bridge.cjs` refuses any name outside `PageCalls`, and those two by name.
9. No call of this layout is offered to an agent, over MCP or otherwise. `electron/preload.js`, `electron/launch-guard.cjs` and their tests stay as they are.
10. Uploading, choosing and removing a site happen only on a click of the operator's. Before a removal or a replacement the store asks.
11. `open` never leads a Chrome tab away that this app only joined (`isOurs` false). It lets go of it and takes another one.
12. When a page asks whether to leave it, `open` and `reload` leave it as it is and answer with the code `unsaved`. The store asks the operator, and only after a yes calls again with `leave: true`.
13. Once the layout is off or its page went away, nothing looks at Chrome any more, and a call that was still waiting for its turn ends with `cancelled`.

## 5. Send

1. `window.mrgooseSwan.send.press` is called from one place: the click handler of the Send button in `arena/`. No store method, shortcut, timer or model answer leads to it.
2. Main refuses, and presses nothing, when: the layout is off, Chrome is busy, the page was loaded again, the tab is on another challenge or scenario, a box differs from `boxes`, the page has more or fewer boxes, the custom site differs from `site`, the models differ, the page's list of models is open (its ticks may not be applied), a run is going, the page asks something, or its Send is missing or off.
3. At the press the client reads the form and `glance` once more, because the operator may have typed on the page itself, and judges and sends what it reads then. It refuses before main is asked when a draft is not on the page yet or `formProblems` is not empty. While Send is being pressed the tab stays on its scenario; one picked meanwhile is gone to afterwards, and the try is written down for the scenario it was sent to.
4. A `Problem` always means not pressed. From the press on, every failure is `unclear`, also a crash of the page, a timeout and a lost connection.
5. Main presses once. It remembers each `sendId` until the app closes and refuses one it has seen.
6. On `unclear` the screen says so, points to Attempts, and does not press again. That sentence is `doubt` of the tab, apart from `problem`, which every job clears. It stays, on Arena and beside Chat, until the operator opens Attempts or closes it, or a later press is known to have gone in.
7. The page picture never presses the page's own Send. `input.pass` takes the operator's clicks, scrolling and typing, and `input-guard.cjs` looks at the page before it passes on each `down`, each `up`, each `keydown` and `keyup`, and each `text`.
   7a. What counts as Send: the button `sendButton()` of `arena-page.js` finds, every other submit button of that form, anything inside one of them, and a label that belongs to one. When a challenge's own form is not recognised, or is being redrawn, every form outside a window of the page counts as that form. Pages without a challenge, such as the one to sign in, have no such form. On a challenge page every other plain button whose words begin with Send, Launch or Submit counts too, wherever it stands, in case the page puts its Send somewhere new. Not counted there: buttons in a window of the page, buttons that open a list, and the one that applies the ticked models.
   7b. A click is refused when the element at its point counts as Send.
   7c. Enter and Space are refused when the focus is on something that counts as Send.
   7d. Enter is also refused in a one-line box of that form, in every box with Ctrl down, and in every box of a form without surfaces, which is a chat scenario, because each of these can send. In a menu, a list or a box of several lines in a form with surfaces it passes. A `text` of line breaks alone is refused in a one-line box of that form, because Chrome takes it as Enter; other text passes.
   7e. While an event is passed on and for one second after it, a listener in the helper's script world, on the window and before the page's own, stops a `click` on Send and a `submit` of that form. It is there in case the page moved after the look or submits a little later. It is taken away before the app aims a click of its own, so it never runs during the click of `send.press`, and at `bringForward`. A submission that it stops after the answer was given is not told to the operator. Its limits: a page that submits more than a second later, or sends without a `click` on Send and without a `submit` event.
   7f. When the page does not answer the look, the event is not passed on: "The page did not answer, so the click was not passed on."
   7g. A refused event ends the batch. The answer is `use-send` with "Use the app's Send button. The picture does not press the page's own Send." The screen shows the sentence and lights its Send button. It does not press it.
   7h. "Launch Batch" stands outside the form and only stages the models, so it passes.
   7i. In the real Chrome window, after `bringForward`, the operator presses what they like. Nothing of this layout acts there.
   7j. The picture does not answer a question of the page's about the send. After a press of Send, by the app or in Chrome, a click in a window of the page (`dialog`, `alertdialog`), and Enter, Space and a `text` of line breaks alone while one is open, are refused with "The page is asking something after Send was pressed. The picture does not answer that. Bring the page forward and answer it there." It has no code, so Send is not lit. Escape and clicks beside the window pass. This ends once 15 seconds have gone by and no window is open. When `send.press` answers `unclear` it does not end by time: only a run that is seen, `bringForward` or a page loaded again ends it, because `send.press` itself waits those 15 seconds. A question that comes later than that is not known as one. A question that is no window of its own is known in those 15 seconds by its buttons: a plain button whose words begin with Send, Launch, Submit, Yes, Confirm or Continue is refused with the same sentence. Other words on such a button are not known.
8. So the page's Send has one way in from this app: `send.press`. A test presses Send through `input.pass` by click, Enter, Space and label, and finds nothing sent.

## 6. Documents and small settings

1. The files are `data/swan/{name}.json` for the six names in `SwanDocuments`. One store owns each: `DossierStore`, `LibraryStore`, `NotesStore`, `PastStore` (attempts), `TriesStore`, `ChatStore`.
2. A store reads once, when it starts. If reading gives a problem, it shows the problem and does not write. If `movedTo` is there, it starts empty and names the file.
3. When the JSON is valid and the shape is not, the store calls `setAside` before it writes.
4. A store writes half a second after the last change, attempts two seconds, and registers its save with `SwanDesk.onSave`. That save answers with the problem when the last changes are not on disk; it never swallows one. It hands a changed document over at once, also while an earlier writing is under way, because main keeps them in order and at the end of the app waits only for what it was given. At the end of the app nobody can be asked, so a problem is only logged there.
5. Files beside them. By the backend: `sources/`, `sources/text/`, `blobs/`, `removed/`. By the main process: `pictures/` and `model-servers.json`, which holds the servers, the removed ones and the encrypted keys. The page can read neither directly. `openSource` opens known kinds of documents only and shows any other file in its folder.
6. Small settings go through `kept(name, start)` under `mg.swan.{name}.v1`. A name begins with its folder, such as `transform.steps`, `arena.tabs`, `past.memory`, `models.main`, so that no two builders meet. No key of a server and no token goes there.

## 7. Stores and tokens

1. A component injects tokens from `desk/tokens.ts`. It never imports the store of another folder.
2. The stores need each other in circles. So a store injects `Injector` and gets another token at the moment it needs it, never in its constructor or a field.
3. The exceptions are `SWAN_BRIDGE`, `SWAN_BACKEND`, `SWAN_ENGINE` and `SWAN_DIALOGS`, which depend on no store and may be injected anywhere.
4. `SWAN_TAKER` gives the store of a taker from `TakerStores`. Only the Desk and Past use it.
5. `ChatStore` implements both `SwanChat` and `TextScreen`.
6. A screen's component is made anew each time it is shown. What has to last is in its store.
7. `SWAN_TRANSFORM` gives the names of the chain on the Transform screen, which the try panel offers as tags.
8. A Library prompt's follow-ups travel in `PastInHand.followUps`. `arena/follow-up-bar.component.ts` puts the next one in the message box once the tab goes on with a try in its chat (`SwanTries.followedIn`). It never sends; another text sent instead lets go of them.

## 8. Screens, shortcuts and look

The order is that of `ScreenList`. `desk/screens.ts` holds the value.

| No. | Screen | Shortcut | File | Class | Takes text |
|---|---|---|---|---|---|
| 1 | 🦢 Arena | Ctrl+1 | `arena/arena.screen.ts` | `ArenaScreen` | no |
| 2 | 🗂️ Dossier | Ctrl+D | `dossier/dossier.screen.ts` | `DossierScreen` | no |
| 3 | 📖 Library | Ctrl+B | `library/library.screen.ts` | `LibraryScreen` | through Save to Library |
| 4 | 🪄 Transform | Ctrl+2 | `transform/transform.screen.ts` | `TransformScreen` | yes |
| 5 | 🎚️ Mix | Ctrl+0 | `mix/mix.screen.ts` | `MixScreen` | yes |
| 6 | 👩🏿‍🎤 Tone | Ctrl+T | `tone/tone.screen.ts` | `ToneScreen` | yes |
| 7 | 🌍 Scripts | Ctrl+3 | `scripts/scripts.screen.ts` | `ScriptsScreen` | yes |
| 8 | 📼 Tape | Ctrl+4 | `tape/tape.screen.ts` | `TapeScreen` | yes |
| 9 | 🏷️ Tags | Ctrl+5 | `tags/tags.screen.ts` | `TagsScreen` | yes |
| 10 | 💬 Chat | Ctrl+6 | `chat/chat.screen.ts` | `ChatScreen` | yes |
| 11 | 🧠 Models | Ctrl+7 | `models/models.screen.ts` | `ModelsScreen` | no |
| 12 | 🏆 Results | Ctrl+8 | `results/results.screen.ts` | `ResultsScreen` | no |
| 13 | 📝 Notes | Ctrl+9 | `notes/notes.screen.ts` | `NotesScreen` | yes |
| 14 | Set Up | none | `set-up/set-up.screen.ts` | `SetUpScreen` | no; a panel over the screen, 480 wide |
| 15 | Compare | none | `compare/compare-root.component.ts` | `CompareRoot` | no; a window of its own, 1000 x 720 |

1. The shell binds the shortcuts of the table. A screen binds its own through `SwanShell.keys` and lets go of them when it leaves.
2. Shortcuts with an owner: Past list Ctrl+Shift+O (`past/`), new chat Ctrl+N (`chat/`), Ask a Model Ctrl+J from any screen (shell, through `SwanArena.toggleDrawer`), refresh Ctrl+R, Get Result Ctrl+Shift+R, tabs Ctrl+Alt+T, Ctrl+Alt+W, Ctrl+Shift+] and Ctrl+Shift+[ (`arena/`). The shell stops Ctrl+R from loading the app again on every screen.
3. Selectors, inputs and outputs of the shared look are in `KitParts`, those of components one group builds and another places in `SharedParts`.
4. On Send To and Put Back, `origin` left out means the screen's own origin, and null means none.
5. Colours are the `--swan-*` names in `SwanColours`, set on `.swan-root` only, light in every case. No other file names a colour.

## 9. How a builder checks the own work

1. The system's Node 24.13.0 is too old for the Angular command line. Use Electron's own, 24.22.1, from `client/`, in Git Bash: `ELECTRON_RUN_AS_NODE=1 NG_CLI_ANALYTICS=false ../node_modules/electron/dist/electron.exe node_modules/@angular/cli/bin/ng.js build --output-path {a scratch folder}`.
2. Types and templates, without a build: `node node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js -p tsconfig.app.json --noEmit`, from `client/`. It works with the system's Node. Look only at the lines of your own folder.
3. `tsconfig.app.json` takes in every file under `src/`. So an error in any unfinished file fails the full build, also when nothing imports it. While several builders work, the full build says little; the check in point 2 says enough.
4. A component's style may have 12 kB at most, or the build fails. Above 4 kB it warns.
5. Backend: `dotnet build backend/MrGoose.Backend.csproj -c Debug -nodeReuse:false -o {a scratch folder}`.
6. The repository keeps no test files. `tests/`, `client/src/**/*.spec.ts` and `client/tsconfig.spec.json` are ignored by git, and there are none on this computer. That includes tests of the launch guard. Tests that are written stay on disk, so say in your report what you wrote and what it found.
   6a. Main process: `tests/swan-{part}.test.cjs`, with Node's own runner: `node --test tests/swan-{part}.test.cjs`. No packages are needed.
   6b. Client: `*.spec.ts` beside the file, with Vitest and jsdom, which are installed, through `ng test --watch=false`, started as in point 1. It needs `client/tsconfig.spec.json`, which has to be made first: it extends `tsconfig.json`, has `"types": ["vitest/globals"]` and includes `src/**/*.d.ts` and `src/**/*.spec.ts`. This way works.
   6c. Backend: small console projects under `tests/`, as before they were taken out of the repository (`git show 268460b --stat`).
7. The state before any Swan code but these contracts, 27-Dec-2026:
   7a. Strict type check and template check: no errors.
   7b. Client build: passes, five warnings about sizes. First bundle 936.16 kB of the 1 MB at which it fails.
   7c. Backend build: passes, no errors, four warnings (`CockpitHub.cs`, `Encoders.cs` twice, `Program.cs`).
   7d. Tests: none there, so none run.
8. What the finished shared pieces ask of the screen builders:
   8a. 4a: the picture sends printable characters as `text` events; a `keydown` types nothing, except Enter. `input.pass` is taken only while `picture.start` answered `live` for that tab; on `still`, offer Bring Forward. Make a new `sendId` for each press. When `Origin.scenario` is "", compare by `Origin.code`. `toggleDrawer()` is called before the Arena shows.
   8b. 4b: `ResultsFolder.changed` says which competition changed last, and the time for "Saved".
   8c. 4c: provide `CODE_STEPS` (`engine/own-names.ts`), and use `ChainRunner` and `IdleFinder` from `engine/`.
   8d. 4d: the tag files are in `core/` (`tag-*.ts`, `token-families.ts`, `json-text.ts`). Since 28-Dec-2026:
      8d1. `token-families.json` also says how a family groups calls and results, writes a tool's input and goes on after a result. It is data only, and Swan Singer uses the same file.
      8d2. `tag-turns.ts` lays blocks out as the published template does, `tag-calls.ts` gives calls and results their numbers, `tag-builder.ts` writes the text.
      8d3. An API is one entry in `tag-apis.ts`. Its file only names the parts that `tag-conversation.ts` found.
      8d4. `core/tag-templates.spec.ts` holds the expected output of all 13 families, rendered from their own templates.
   8e. 4e: `tapeBuild` takes a broken tool input or a false date without a problem, so Tape checks those itself. `data-swan-box` is on every exact text box, so the markers look only at those of the Arena and Chat.
   8f. 4f: `keepText()` shows the Library itself. `restore` takes the name that DELETE gave as `removed` and answers with the name the file has now.
   8g. 4g: put `aria-current` on the open chat's row. The Compare window's root has the class `swan-root`, `kit/swan.css` and one `swan-dialog-host`. Set Up uses `swan-menu`, not `menuAt`, which would lie behind the panel.
   8h. All: the standard layout's `styles.css` reaches this layout too, so avoid the class names `.card`, `.chip`, `.btn`, `.row`, `.field` and `.step`.

## 10. Changes in files outside these folders

1. `electron/main.js`: register `electron/swan/preload.js` with `session.registerPreloadScript({ type: 'frame', filePath })` on the main window's session, add `--mrgoose-swan` to that window's `additionalArguments`, call `electron/swan/ipc.cjs` with the Claude bridge, the Playwright bridge and the Chrome turns, wait for the flush at close, two seconds at most, and give the backend `MRGOOSE_SWAN_DIR` (`{data}/swan`). In a development run the database is not in the data folder, so the backend cannot work the folder out by itself.
2. `backend/Program.cs`: one line, `app.MapSwan();`.
3. `client/src/main.ts`: the choice in section 3. `client/src/app/pages/`, the Settings page: one switch.

## 11. Models

1. The client asks only through `SwanModels.ask`, and that only through `models.ask`. Main takes three kinds of route, Claude, a server from its own list and OpenCode (point 8), and refuses all else. Nothing here uses `OpenRouterClient`, `KeyStore`, `backend.organizerChat` or `window.mrgoose.claude.send`. A test fails when a file under `swan/` or `electron/swan/` names one of them.
2. Servers follow map-chat-models.md, G1 to G3, without servers from OpenCode's settings: private addresses only, checked when added and at each question, no redirects, keys with `safeStorage` as in `electron/secure-key.js`, and "(your key)" in place of the key in every sentence. When `safeStorage` is not available, a key is refused and not written down in the open.
3. `claude-plain.cjs` asks a plain question, as in map-chat-models.md, G5.
   3a. It uses `find`, `invocation` and `kill` of the existing bridge and its `createParser`, and changes nothing in it. It does not use `send`.
   3b. No tools, no MCP configuration, no settings files, no saved session, no brief, and no place in Chrome's queue. The text goes in through stdin.
   3c. From Claude's environment it takes away every variable that begins with `ANTHROPIC_` or `CLAUDE_CODE_USE_`, and `ELECTRON_RUN_AS_NODE`. `CLAUDE_CODE_OAUTH_TOKEN` stays: `auth status` then says `oauth_token` and names no subscription, but that token can only be made with one, so it counts as signed in when the variable is there. The sign-in is asked in the same environment.
   3d. Before each question it makes sure that the sign-in is a subscription, once in ten minutes at most. Else the answer ends with a problem and nothing is asked.
   3e. Limits: 10 minutes, and 200,000 characters, then "This chat is too long for Claude Code. Start a new one."
4. With Claude there is no "Off" for thinking: the menu does not offer it while Claude is the main model, and one that was kept goes out as low.
5. Pictures with Claude: when the last question has one, Claude is passed over with "Claude Code gets text only here. Pick a model of your own, or take the pictures out." Pictures of earlier questions go as "[A picture was here: {name}]". When Claude is the only one in the line, Chat says the sentence before it sends, and keeps the box as it is.
6. Claude takes no temperature and no top p. `sampled` is then false, and Scripts says ", at its server's own settings because it refused the temperature" for a server, and ", at its own settings, because Claude Code takes no temperature" for Claude (new words).
7. Main stops every answer that is under way when the layout is turned off, the page loads again or the app closes.
8. OpenCode (`opencode-service.cjs`, `opencode-plain.cjs`), ported from `OpenCodeClient.swift` and `OpenCodeRun.swift`, against the v2 API of OpenCode 2.6.6.
   8a. Only the service on this computer is asked. Its address and password are read fresh from OpenCode's own `service.json` for each call, never kept and never shown.
   8b. Offered are the models of the provider `opencode-go`, those of `opencode` with a price of zero, and those whose address is private (`isPrivate`). Every other one could bill each word: it is counted, not offered, and refused again right before a question. This is stricter than Swan Singer, which lists them with a mark.
   8c. Each question gets a session of its own in an empty folder outside every project, with all tools refused, and the session is deleted afterwards. The app waits for that when it closes.
   8d. The answer is read again every 0.4 seconds, and only what is new is passed on. Limits as with Claude: 10 minutes and 200,000 characters.
   8e. Pictures of the last question go along when the model takes them. There is no temperature and no top p, so `sampled` is false.
   8f. A thinking level goes out as the model's own nearest one; "Off" as `none`, `minimal` or `low`.

## 12. Ask Google on Scripts

1. The button is there only while no model can be asked. One click asks for the one lit language. No timer, no store and no other screen calls it.
2. `scripts/` cuts the text with `translateSplit`, calls `POST /api/swan/google` once for each piece with a body, one after the other, reads each `body` with `translateParse`, and joins `lead`, translation and `trail`. It stops at the first piece that fails.
3. The backend sends a POST to the one address it holds: `https://translate.googleapis.com/translate_a/single` with `client=gtx&sl=auto&tl={code}&dt=t`, and the text as `q=` in the body. The builder checks that the address is the `endpoint` in `dash-engine.js`. `code` is letters, digits and hyphens, 12 at most.
4. No key, no cookie, no redirect followed, 20 seconds, nothing in a log. When Google cannot be reached: 502 with "Google Translate could not be reached. Try again later." (new words).
5. The rest of ten minutes after 429, 403 or a redirect is kept by the client (`scripts.googleRestsUntil`).

## 13. Only a real run can tell

1. How fast the live picture is. `PictureBridge.start` says whether it is `live` or `still`.
2. What Claude Code reports as `authMethod` for a subscription. Until it is seen, `claude-plain.cjs` offers no model: a word it does not know counts as `other-sign-in`.
3. Whether the arguments in map-chat-models.md, G5 point 2, work together.
4. Where LM Studio's `lms.exe` and `tailscale.exe` are on Windows. When they are not found, "Start Server" and the Tailscale panel say so.
5. Whether the listener of section 5, point 7e, comes before the page's own in the shared Chrome. The look in 7b to 7d does not depend on it.
