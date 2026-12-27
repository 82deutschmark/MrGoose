# Swan Singer layout in MrGoose: plan

Author: Claude Opus 5.6
Date: 27-Dec-2026
Status: building. Nothing in this plan has been tested yet unless it says so.

## 1. Goal

One optional layout inside MrGoose that mirrors the Mac app Swan Singer: the same screens, order, wording, density and shortcuts, with several models picked for one form and a separate Send button. Off by default, remembered on this computer. With it off, MrGoose looks and behaves as it does today.

## 2. Scope

In:

1. A layout switch, the Swan shell (sidebar, shortcuts, chat list, model card) and all thirteen screens: Arena, Dossier, Library, Transform, Mix, Tone, Scripts, Tape, Tags, Chat, Models, Results, Notes. Also Compare and Set Up.
2. Batch and Send on the Arena.
3. A double-click start.
4. Tests on the tutorial `training-beginner-agent` / `five-hundred-dollar-discount`.

Out:

1. Any change to how the standard layout looks or works, apart from one switch in its Settings.
2. Any change to the launch guard for agents.
3. Paid model APIs. Models come from the Claude Code connection, or from servers on the operator's own computers.
4. A pull request.

## 3. Decisions

1. Colours: Swan Singer's light palette, scoped to the Swan root.
2. Arena page: the shared, signed-in Chrome that MrGoose already drives. A second embedded browser would need its own sign-in. The page is shown beside the panel as a live picture that passes on clicks, scrolling and typing, with a button that brings the real Chrome window forward. How fast this feels is unknown, so it is tried first (step 5.1). If it is too slow, the button and a still picture remain, and that goes on the list of differences.
3. Page helper: Swan Singer's own `arena-page.js`, run in an isolated script world. Its licence is checked before it is copied.
4. Tabs: each Swan tab is one Chrome tab, eight at most. MrGoose never closes a tab it did not open.
5. Storage: whole JSON documents under `data/swan/`, written to a temporary file and renamed. An unreadable file is moved aside, never overwritten. No database change, so the standard version still opens the same database.
6. Small settings: `localStorage` with the prefix `mg.swan.`, through one helper that can tell "never saved" from "saved empty".
7. Text engine: the existing `dash-engine.js`, run in a worker.
8. Script respelling: one backend endpoint that calls Windows' own `icu.dll`.
9. Scenario identity: the Arena's own scenario id, not the short code, because codes repeat between challenges.
10. Tries, notes, dossier and library are kept apart from the standard layout's own tables, because the fields differ.

11. Chat and models:
   11a. A Swan chat asks Claude Code a plain question with no tools. It does not get the Arena tools or the page-driving brief that the standard chat uses, and it never waits for Chrome.
   11b. Claude's models may be main, fallback and translator. Without a model server on the operator's own computers there would otherwise be none.
   11c. Claude is offered only when Claude Code is signed in with a subscription. Variables that could point it to a paid key or another provider are removed first. What the sign-in check reports for a subscription still has to be tried.
   11d. Model servers on the operator's own computers are reached from the main process, with keys in protected storage. Public addresses are refused.
   11e. Codex and Gemini are left out. OpenCode was too, because it can reach providers that cost money; it was added later for its models that do not (contracts, section 11 point 8).
   11f. With Claude, "Off" is not offered for thinking, and pictures are refused.
   11g. Compare is a window of its own. Set Up is a panel.
   11h. This part is built before Dossier, Scripts and the assistant drawer, which need it.

## 4. Architecture

1. `electron/swan/`: everything the main process adds.
   1a. `layout.cjs`: reads and writes the layout choice.
   1b. `preload.js`: exposes `window.mrgooseSwan`. The existing `preload.js` is not touched.
   1c. `ipc.cjs`: registers the `swan:*` calls. They answer only the main window's main frame, and only while the layout is on.
   1d. `swan-bridge.cjs`: runs the page helper, keeps each call to one challenge, takes turns through the existing Chrome lock.
   1e. `send.cjs`: the only code that presses Send.
   1f. `documents.cjs`: JSON documents, file dialogs, save to file.
2. `client/src/app/swan/`: the layout, loaded only when it is on.
   2a. `shell/`, `kit/`, `desk/`, `engine/`, `core/`: shared pieces, one owner each, built before the screens.
   2b. One folder per screen.
3. `backend/SwanEndpoints.cs`: respelling, reading saved results read-only, packing sites.
4. Reused as they are: `ChromeTurns`, `pinned`, the Playwright bridge, the Claude Code bridge, `tools/tone.ts`, `tools/marker-board.ts` and most of `tools/tape-config.ts`.

## 5. Order of work

1. Try the live page picture and the isolated page helper against Chrome, reading only.
2. Layout switch, preload, shell, sidebar, shortcuts.
3. Shared pieces: kit, Desk, documents, engine worker, Arena types.
4. Screens, by separate helpers that each own their files:
   4a. Arena: Write, header, tabs, batch, Send.
   4b. Brief, Attempts, tries, own sites, Results.
   4c. Transform, Mix, Tone.
   4d. Scripts, Tags.
   4e. Tape, marker column.
   4f. Dossier, Notes, Library, Past list.
   4g. Chat, Models, Set Up, Compare.
5. Build, unit tests, then the real app at 1320 x 820 and at 960 x 560.
6. One batch and Send on the tutorial.
7. Independent review, fixes, and a check that the standard layout is unchanged.
8. Double-click start, docs, push to the fork.

## 6. Rules for Send

1. Send exists only while this layout is on. It is one named call that no agent tool reaches.
2. It refuses when the page is on another scenario, a text in the app is not on the page yet, the Arena would refuse something, a run is going, or the page's Send is missing or off.
3. It checks that the page holds exactly the form shown, then presses once with a real click.
4. It never presses again by itself. When the outcome is unclear it says so and points to Attempts.
5. "Launch Batch" on the page only stages the chosen models. Send is what costs energy.
6. `launch-guard.cjs` stays as it is and keeps blocking agents.

## 7. Known differences from the Mac

1. The Mac's find bar inside text boxes has no equivalent.
2. Selecting several stretches in Mix uses Ctrl-click and Ctrl-drag.
3. A text box changes carriage returns to line feeds once something is typed in it.
4. QR, Aztec and barcode patterns may differ while holding the same text.
5. Models used through Claude Code take no temperature or top p, so the translator loses its looser word choices. They report no tokens a second and take no pictures here.
6. Codex and Gemini are not offered in Chat. OpenCode is, without the models that bill each word.
7. Set Up's assistant step gives MrGoose's own MCP command. Swan Singer's helper program is not ported.

## 8. Verification

1. Unit tests for the ported engines, using Swan Singer's own test cases.
2. Tests that Send presses at most once, refuses on a changed form, and is absent while the layout is off.
3. The existing launch-guard tests pass unchanged.
4. The whole flow in the real app on the tutorial, and every other screen, with screenshots compared with the Swan Singer source.
5. Restart keeps the layout. Switching it off brings the standard layout back.

## 9. Docs to change

1. `CHANGELOG.md`: one entry for the layout.
2. The user documentation: how to switch it on and off, and what Send does.
