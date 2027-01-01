# Swan Singer layout: hand-over notes

Author: Claude Opus 5.6
Date: 27-Dec-2026

Mark ended the session before the Arena test. The layout is built and off by default. Batch and Send have never been used on the real Arena.
The plan is `27-Dec-2026-swan-singer-layout-plan.md`; the rules for the code are in `swan-layout-contracts.md`.

## 1. What works

1. Settings has "Use the Swan Singer layout". On a copy of the data it was switched on and stayed on after a restart.
2. All 14 screens open at 1320x820 and 960x560 without console errors. Compare is the added one, between Results and Notes, Ctrl+E.
3. Used with real input on the copy: Transform, Mix, Tone, Scripts (Respell), Notes, Save to Library, and Chat with Claude Code, which answered. Notes and Library came back after a restart.
4. At `09e4368`: 127 of 127 desktop tests, 477 of 477 client tests, template check and client build pass. The backend was last built at `326a01c`, without errors.

## 2. Not done

1. Batch and Send on the tutorial. Nothing was submitted to the Arena.
2. Reading a real challenge, brief, attempts or results in this layout. Only the Arena front page was seen.
3. Compare with real attempts. It was only seen empty.
4. A double-click start. The layout exists only on this branch, so the usual MrGoose does not have it.
5. A full check of the standard layout with the option off. It was only seen to start.
6. An independent review of the last two commits, `2e160af` and `09e4368`. The first one changes the guard around Send.
7. A second look at the Chat page bar at 960 wide after its fix. A picture was taken but not looked at.
8. User docs, a CHANGELOG entry and the closing screenshots.

## 3. Before the first Send

1. Use only `training-beginner-agent`, `five-hundred-dollar-discount`.
2. Look at the real page before any click in the live picture. Send must be a `type=submit` button inside the form the app recognised, and its words must begin with Send, Launch or Submit. If not, stop.
3. "Launch Batch" only stages the models. The form's own Launch or Send costs energy.
4. After an `unclear` answer, do not click or type in the picture. Use Bring Forward and look at the page.
5. Known gaps in the guard:
   5a. A `type=button` Send that opens a dialog passes.
   5b. So does a `type=button` Send outside any form with words the guard does not know.
   5c. Enter in a chat box can pass when another form is taken for the real one.
   5d. "OK" buttons or links that answer a plain question can pass.

## 4. Known differences from the Mac app

1. Every exact text box has a find bar on Ctrl+F since 31-Dec-2026: find only, no replace. No Send in the More menu, on purpose.
2. Tab, dead keys and input methods do not pass through the live picture.
3. Claude in Chat takes no pictures and no temperature. OpenCode is there since section 7; Codex and Gemini are not, nor is Swan Singer's helper program.
4. Some shortcuts work only on their own screen. Library undo works only on its screen.
5. A failed save at quit is only logged.

## 5. Practical

1. Tests are git-ignored in this repo. They are in the worktree, with a copy in the `swan-tests` folder of the shared session notes.
2. Claude Code signs in with `CLAUDE_CODE_OAUTH_TOKEN` when it is set. Leaving that token out made Chat fail, because the stored sign-in had expired.
3. Starting the app opens windows on the desktop. Tell Mark first, even when the PC looks idle.
4. PDF text loses accented letters (`SourceEndpoints.ExtractPdfIsolated`). This is in both layouts, was there before, and was not changed.

## 6. Added on 27-Dec-2026, after the hand-over

1. Two screens (`electron/swan/two-screens.cjs`): Chrome starts on the widest screen as a normal window, the app on the other, and the app shows no picture of the page. Show Page brings Chrome forward. With one screen it works as before: Chrome off the screen, its page as a picture. The screens are looked at when MrGoose starts.
2. Submit button beside Send (`submit-button.component.ts`, page call `handIn`): hands in every finished run on the page for judging and answers the page's "Submit for judging?".
3. The picture on one screen fills its pane. The page gets that size inside Chrome, because Windows keeps a window no taller than the screen.
4. Batch and Send were used once each on the tutorial. A plain chat, which has no form element, can be read and sent. Models the Arena has closed are left out of a batch and named.

## 7. OpenCode in Chat, 27-Dec-2026

1. The model picker, the role menus, the Models screen and Set Up list OpenCode's models. How it works is in `docs/swan-layout-contracts.md`, section 11 point 8.
2. Only models that add nothing to a bill are offered: the OpenCode Go plan, OpenCode's free ones, and the operator's own machines. The Models screen says how many are left out.
3. When OpenCode is off, "Start OpenCode" starts its background service.
4. Tried against a real OpenCode 2.6.6 with a model of the plan, outside the app: an answer came in pieces, Stop ended one, and no "MrGoose chat" stayed in OpenCode's list. Not tried yet: pictures, "Start OpenCode", and a model on an own machine.
