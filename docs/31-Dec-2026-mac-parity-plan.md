# Swan Singer layout: up to date with the Mac app, plan

Author: Claude Mythos 5.2
Date: 31-Dec-2026
Status: building. Nothing here is tested or tried on the real page unless it says so.

## 1. Goal

The Swan Singer layout in MrGoose does what the Mac app Swan Singer does at its commit f2ee593 (31-Dec-2026). The owner's word: the two are the same tool for the same job, one on the PC and one on the Mac.

## 2. Where the gap is written down

`docs/mac-parity/` has one page for each area, made on 31-Dec-2026 by nine readers who compared both code bases without running either. Each piece there has a name such as `send-4`, what the Mac does, what the port has, and building notes. 129 pieces: 8 the port has, 40 it has in part, 81 it lacks.

1. `send.md`: sending, series, batches, submitting to the judge, chat pages.
2. `tabs.md`: tabs, kept forms, calendar times, what is running.
3. `steps.md`: what the agent did step by step, and looking around in a scenario's world.
4. `library.md`: the Library as a research workbench.
5. `dossier.md`: every challenge the Arena lists, worlds, markers.
6. `codes.md`: short codes, and keeping sealed text from assistants.
7. `text.md`: the text tools and the engine file.
8. `assistant.md`: the tool server for assistants.
9. `rest.md`: Chat, Models, Set Up, Results, Past, Notes, Compare, the shell.

## 3. Decisions

They follow the Mac app's own rules. Where they disagree with `27-Dec-2026-swan-singer-layout-plan.md` or `swan-layout-contracts.md`, this page wins, and the contracts page is brought in line at the end.

1. Sending and submitting are as on the Mac. A finished run is submitted to the judge by itself. A try can be sent several times in a row. Send may try once more after a click that certainly missed. This replaces contracts section 5 points 1, 3 and 5 and the plan's section 6 point 4.
2. Assistants get the Mac's tools, by the Mac's names and inputs, from a second server, `mcp/swan-server.cjs`. They may send and submit, as on the Mac. This replaces contracts section 4 point 9. MrGoose's own server, its tools and its launch guard stay as they are.
3. No limit on tabs, as on the Mac since 29-Dec-2026. A page left behind lets go of its memory. This replaces decision 4 of the plan.
4. A scenario whose key is only words goes by its short code (first letters), as the Mac's page helper gives it. The Arena's id still never travels without its challenge.
5. Storage stays whole JSON documents and plain files under `data/swan/`, written through the main process. No change to MrGoose's database. New: kept forms (one file for each tab), steps (one file for each run), `filings.json`, `workbench.json`, `explored.json`.
6. Names, wording and shortcuts are the Mac's wherever Windows allows it.
7. The standard layout is not changed, apart from lines that register a new part.
8. The base stays MrGoose 1.1.0. Moving the layout onto 1.2.0 is not part of this.
9. No tests are written or run and no app is started (owner's rule for this work). A builder's report says what was left out.

## 4. Order

1. Wave 1, shared ground, no screens: the page helper carried over from the Mac's file; the rules in `client/src/app/swan/core/` (days, series, short codes, seal, kept forms, steps, markers, glossary, workbench, librarian, research notes); the engine file; the main-process parts for kept forms, steps and worlds; the line from an assistant to the running app with the catalogue of tools.
2. Wave 2, the Arena screen: submitting by itself, series and counts, chat pages, kept forms, calendar times, tabs without a limit, the list of what is running.
3. Wave 3, the other screens: steps under an attempt and in Compare, Explore, the Dossier's lists and marker pages, the Library's four views, the librarian, Set Up, Notes.
4. Wave 4, assistants: every tool behind the line, the seal on every answer, who opened a tab.
5. Wave 5: the contracts page and the hand-over notes say what is true; one build of client, main process and backend.

## 5. Where this stands

| Wave | State |
|---|---|
| 1 | in progress, Claude Mythos 5.2, 31-Dec-2026 |
| 2 | not started |
| 3 | not started |
| 4 | not started |
| 5 | not started |
