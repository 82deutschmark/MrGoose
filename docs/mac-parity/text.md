# Gap map: Text tools: Transform, Mix, Tone, Scripts, Tape, Tags and the generated text engine

In this area the port is almost level with the Mac. Every screen (Transform, Mix, Tone, Scripts, Tape, Tags) was ported file by file and none of the Mac's view or core files for them changed after the cut. The one real gap is the engine file: the port's client/public/engine/dash-engine.js is byte for byte the Mac's of 27 December 21:22 (commit 43c2285, with the 39 emojis), so it lacks the three rebuilds of 29 December (ed004c4, 0f718d7, 17a90cc): three new transforms (ambiguous characters, hide in emoji, zipped fruit; 196 becomes 199) and the fix that leaves markers alone. One small rule that Tape depends on changed in the Mac's Dossier (examples follow the challenge opened last) and the port still has the old rule. On Tags it is the other way round: the port's rework of 28 December is newer than the Mac's main branch, where the same work sits unmerged on origin/claude/tags-tool-fix (0827e75), so nothing is to be built there and the port's token-families.json must not be replaced by the Mac main copy. A find bar in text boxes is the only older Mac feature of this area that the port lacks.

## Piece text-1: Engine file brought to the Mac's current one: ambiguous characters, hide in emoji, zipped fruit, markers left alone

State in the port: lacks it. Size: small. Needs: nothing

On the Mac: The Mac's text engine was rebuilt three times on 29 December. It gained three transforms: ambiguous characters (id ambiguous, group language games; whole English and German words become one of five characters with several meanings, their emoji, or both; setting 'output' = characters, emoji or both), hide in emoji (id emojihide, group stealth; the text sits behind one emoji in invisible variation selectors; setting 'emoji') and zipped fruit (id emojizip, group stealth; the same, zipped first with fflate; setting 'emoji'). Ambiguous characters leaves {{markers}} alone (17a90cc). The QR code keeps the note that fits an app without an image (APP_NOTES in engine/entry.ts, 0f718d7). The count in the README went from 196 to 199. Assistants get the new ones through transforms and transform.

Mac files: MAC/Sources/SwanCore/Resources/dash-engine.js, MAC/engine/entry.ts, MAC/scripts/build-engine.sh, MAC/THIRD_PARTY_NOTICES.md, MAC/Tests/SwanCoreTests/Resources/golden.json, MAC/CHANGELOG.md

Seen in the port: client/public/engine/dash-engine.js has git blob e9af77e5, 488,774 bytes, which is exactly the Mac's file at 43c2285 (27-Dec 21:22). The Mac's origin/main blob is 3e6ee957, 517,561 bytes. A search for emojihide, emojizip or ambiguous in client/src/app/swan finds nothing, and nothing needs to be there: the board (client/src/app/swan/board/board-names.ts, boardGroups) and the search are built from the engine's catalog, group emojis in kit/emoji.ts go by group name (stealth and language games are both there). The port's last change to the file is a7bc210 (28-Dec 00:35, the 39 emojis).

Building notes: 1. Replace client/public/engine/dash-engine.js with the Mac's blob from origin/main. Do not copy the file from the Mac checkout on this PC: that working copy has CRLF line ends (530,640 bytes) and the bundle holds 57 multi-line template strings, so CRLF would change outputs. Write the blob itself, for example in Git Bash: git -C <mac checkout> show origin/main:Sources/SwanCore/Resources/dash-engine.js > client/public/engine/dash-engine.js, then check that git hash-object --no-filters gives 3e6ee9579f42a3fb2fa2e3e5986d36678c92c4f9. The port's present file is LF on disk. 2. Nothing else in code has to change: the engine's door (engine/entry.ts) got no new function, so PASSED_ON in client/public/engine/dash-worker.js, contracts/engine.ts, engine/engine-client.ts and worker-link.ts stay as they are. The new code uses only TextEncoder, TextDecoder, Uint8Array and DataView, no new globals. 3. The same file serves three users, so all three get the new transforms at once: the Swan screens (worker), the standard layout's Tools page (client/src/app/tools/dash-engine.ts loads engine/dash-engine.js as a script) and the agents' text_transforms and text_transform (electron/text-tools.cjs runs it in a vm context with TextEncoder, TextDecoder, btoa, atob handed in from outside). Check zipped fruit there once, encode and decode, because the byte arrays come from another realm than fflate's own. 4. Words: README.md line 35 and the header of client/src/app/tools/dash-engine.ts say 196; make it 199. Add the fflate 0.8.3 MIT notice (text in the Mac's THIRD_PARTY_NOTICES.md, section fflate) to NOTICE or client/public/engine/LICENSE.txt. Add a CHANGELOG.md entry (the file is git-ignored and kept on disk). 5. Tests are git-ignored too: client/src/app/swan/engine/engine.spec.ts is on disk and only asks for more than 100 transforms; add round trips for the three new ids, with the cases the Mac added to Tests/SwanCoreTests/Resources/golden.json in ed004c4 (33 lines).

New port files: 

Changed port files: client/public/engine/dash-engine.js, NOTICE, README.md, client/src/app/tools/dash-engine.ts, CHANGELOG.md, client/src/app/swan/engine/engine.spec.ts

Cannot be the same: The Mac builds the file with scripts/build-engine.sh from a private repo; the port only takes the finished file. Whether the invisible characters of hide in emoji and zipped fruit survive the port's way into the Arena page (Put Back, then the page fill in electron/swan) was not tried by anybody; it can only be seen in a real run.

## Piece text-2: Tape's examples follow the challenge opened last

State in the port: has part of it. Size: small. Needs: The Dossier piece of another area (every challenge the Arena lists) for the 'last' case; the reorder itself needs nothing.

On the Mac: Tape offers the agent's own run for the white box worlds of one challenge: the one whose worlds stand first in the Dossier. Since 27 December (7e35d7e and the Dossier work before it) the Mac moves a challenge's worlds to the front every time that challenge is opened, also when they were in the Dossier before, and puts worlds that were only read along with the Arena's list at the end. Before, only new worlds went to the front, so going back to an earlier challenge left Tape on the other one's examples.

Mac files: MAC/Sources/SwanCore/Dossier.swift, MAC/Sources/SwanSinger/DossierView.swift, MAC/Sources/SwanCore/TapeWorld.swift

Seen in the port: client/src/app/swan/dossier/worlds.ts, mergeWorlds(fresh, kept), returns [...added, ...known.values()] with the comment 'New worlds come first': a challenge that is known already keeps its old place. client/src/app/swan/tape/tape-world.ts, pickWorlds, takes the worlds of usable[0].slug, which is right and is the same as TapeWorld.pick on the Mac. So Tape's own code needs no change; the order it is handed is the old one.

Building notes: In dossier/worlds.ts give mergeWorlds a third argument last (default false), as Dossier.merge(_:into:last:) in the Mac's Dossier.swift: with last, return kept then fresh; without it, return fresh, then the kept worlds whose slug is among the new ones, then the other kept ones. In dossier/dossier.store.ts (line 57) pass last = true when the challenge was not opened by the operator, that is when it was read along with the Arena's list. That second case exists only once the Dossier reads every challenge by itself, which is another area's piece; until then only the reorder for a challenge opened again matters. tape/tape-shelf.ts (know) already follows any change of the list. Both files belong to the Dossier builder, so this is best given to whoever changes the Dossier.

New port files: 

Changed port files: client/src/app/swan/dossier/worlds.ts, client/src/app/swan/dossier/dossier.store.ts

Cannot be the same: 

## Piece text-3: Tags: the port is newer than the Mac's main branch

State in the port: has it. Size: small. Needs: nothing

On the Mac: Tags builds a conversation from nested blocks in the markers of a model family. On the Mac's main branch it is as it was on 24 December (fbfb5f9). The rework of 28 December (every family's tool calls as its own template writes them, ids on calls and results, the OpenAI Responses API and the Gemini API beside Claude, blocks for Codex, OpenCode and Antigravity, the Tags menu on Transform giving a whole call) was written for both apps at the same minute, but on the Mac it is only on the unmerged branch origin/claude/tags-tool-fix (0827e75), whose own changelog says it was never compiled or tested there.

Mac files: MAC/Sources/SwanCore/TagBlocks.swift, MAC/Sources/SwanCore/TagExamples.swift, MAC/Sources/SwanSinger/TagsView.swift, MAC/Sources/SwanCore/Resources/token-families.json

Seen in the port: Port commit 7cfc3f9 (28-Dec 20:20) changed 22 files: client/src/app/swan/core/tag-apis.ts, tag-builder.ts, tag-calls.ts, tag-claude.ts, tag-conversation.ts, tag-gemini.ts, tag-inputs.ts, tag-kinds.ts, tag-openai.ts, tag-turns.ts, json-text.ts, token-families.json, token-families.ts, tags/*.ts, kit/emoji.ts. The port's core/token-families.json is blob a392afa9 (21,142 bytes in git), identical to the copy on the Mac branch claude/tags-tool-fix. The Mac's main copy is the older 67a74310 (19,046 bytes), which is what the port had at 2fa0425. Sources/SwanCore/TagBlocks.swift, TagExamples.swift and Sources/SwanSinger/TagsView.swift have no commit on main after 24 December.

Building notes: Nothing. One warning for whoever copies data files from the Mac: do not take token-families.json from the Mac's main branch, it would be a step back. If the Mac branch is merged one day, the two copies are the same file and have to stay so (contracts, section 9 point 8d1).

New port files: 

Changed port files: 

Cannot be the same: 

## Piece text-4: Find in text boxes (Ctrl+F)

State in the port: lacks it. Size: medium. Needs: nothing; exact-text.component.ts is the shared text box of every screen, so one builder only

On the Mac: Every exact text box on the Mac (input, output, notes, on all text screens) has the system's find bar with search as you type, because it is built on the Mac's own text view (ExactTextView.swift: usesFindBar, isIncrementalSearchingEnabled). This is older than the cut, but the port never got it.

Mac files: MAC/Sources/SwanSinger/ExactTextView.swift

Seen in the port: docs/27-Dec-2026-swan-singer-layout-handover.md, section 4 point 1: 'No find bar in text boxes.' client/src/app/swan/kit/exact-text.component.ts is a real textarea over a layer that holds the same text for colours; it has no find and binds no Ctrl+F.

Building notes: A small find bar of the kit's own, shown over the box that has the focus on Ctrl+F: a field, next and previous (Enter, Shift+Enter), a count, Escape closes. Search the textarea's value without regard to case, select the hit with setSelectionRange and scroll it into view; the layer behind the textarea can colour all hits through the existing tint pieces (tintPieces in kit/text-places.ts). It must work in read-only boxes too (Output). Bind the key inside exact-text (keyed) so that it counts only for the focused box and needs no row in the shell's shortcut table. Electron's findInPage is no help: it searches the whole window and does not select inside a textarea.

New port files: client/src/app/swan/kit/find-bar.component.ts

Changed port files: client/src/app/swan/kit/exact-text.component.ts

Cannot be the same: The Mac gets the bar from the system, with its own look and its replace field. Here it is a bar the app draws itself, find only.

## Piece text-5: Transform screen: chain, board, filter, settings, Put Every Box Back, menu

State in the port: has it. Size: small. Needs: nothing

On the Mac: The chain strip on top, input beside output, the filter with a readout of what a click will do, the board of every name (engine transforms, scripts, small codes), a step's own setting, Tags menu on the input, Use as Input, Send To, Put Every Box Back, Put Back, Copy, Copy Link to Chain, undo, the size of the names, and the Transform menu with its shortcuts.

Mac files: MAC/Sources/SwanSinger/TransformView.swift, MAC/Sources/SwanSinger/TransformModel.swift, MAC/Sources/SwanSinger/TransformBoard.swift, MAC/Sources/SwanSinger/TransformStrip.swift, MAC/Sources/SwanSinger/TransformChain.swift, MAC/Sources/SwanSinger/TransformPutAll.swift, MAC/Sources/SwanSinger/BoardNames.swift

Seen in the port: client/src/app/swan/transform/transform.screen.ts, transform.store.ts, transform-menu.ts, chain-strip.component.ts, chain.ts, put-all.component.ts, put-all-list.component.ts and board/ (board.component.ts, board-names.ts, filter-row.component.ts, idle-finder through engine/). The store has the same members as TransformModel.swift (light, lightNext, move, duplicate, remove, clearChain, setParam, closeSetting, pickFirstMatch, copyLink, useOutputAsInput, hasOwnNames). Every menu entry of TransformCommands is in COMMANDS of transform-menu.ts with the Ctrl form of its key. No Mac file Transform*.swift or BoardNames.swift changed after the cut.

Building notes: Nothing here. The three new transforms appear on the board by themselves once the engine file is replaced (first piece). Put Every Box Back hands the texts to SwanDesk.putEveryBoxBack; if the Arena builders change how boxes are written (added surfaces), that stays their side.

New port files: 

Changed port files: 

Cannot be the same: On the Mac, Copy Output and Use Output as Input are in the menu bar and work from any screen. In the port the screen binds its keys through SwanShell.keys and lets go of them when it leaves, so they work on Transform only (handover, section 4 point 4).

## Piece text-6: Mix screen

State in the port: has it. Size: small. Needs: nothing

On the Mac: One message changed in parts: click a word and give it its own script, marks or cipher, or let a slider do as many words as wanted, shuffle, keep words plain, and save mixes by name.

Mac files: MAC/Sources/SwanSinger/MixView.swift, MAC/Sources/SwanSinger/MixModel.swift, MAC/Sources/SwanSinger/MixBar.swift, MAC/Sources/SwanSinger/MixRunner.swift, MAC/Sources/SwanCore/Mixer.swift

Seen in the port: client/src/app/swan/mix/mix.screen.ts, mix.store.ts, mix-bar.component.ts, mix-runner.ts, mixer.ts, mix-words.ts, message-words.ts. The store has the members of MixModel.swift (byHand, keepPlain, letGo, lightRest, setAmount, setJoins, shuffle, save, forget, use, useChain, canSave, counts). Kept under mix.draft, mix.saved, mix.text. Mixer.swift, MixModel.swift, MixBar.swift, MixRunner.swift and MixView.swift have no commit after the cut.

Building notes: Nothing. Mix shares the board, so it gets the new transforms with the engine file.

New port files: 

Changed port files: 

Cannot be the same: 

## Piece text-7: Tone screen, with the bigger emoji pool

State in the port: has it. Size: small. Needs: nothing

On the Mac: Clean text in, the same text as one person would have typed it: nine habits on sliders (typos, filler words, pauses, word quirks, lazy typing, emojis, swearing, line-break marks, backticks), fancy emojis, language, a roll number with Roll Again, four ready-made people, tones saved by name. Since 27 December 21:22 the emoji sprinkle draws from 39 more emojis.

Mac files: MAC/Sources/SwanSinger/ToneView.swift, MAC/Sources/SwanSinger/ToneModel.swift, MAC/Sources/SwanCore/Tone.swift

Seen in the port: client/src/app/swan/tone/tone.screen.ts, tone.store.ts, tone-controls.component.ts, strength-slider.component.ts, on top of client/src/app/tools/tone.ts (HABITS, PEOPLE, RUNNING_ORDER in the Mac's order, the ten languages, toneSteps). The 39 emojis are in: port commit a7bc210 put in the Mac's engine file of 43c2285, and the hashes match.

Building notes: Nothing.

New port files: 

Changed port files: 

Cannot be the same: 

## Piece text-8: Scripts screen: respelling, translating, columns

State in the port: has it. Size: small. Needs: nothing

On the Mac: The text in other writing systems, picked as tiles by how they are read. Respell gives the same words in another script's letters and follows the typing; Translate asks the operator's own translator model, one language after another, with temperature and top p fields; Ask Google is offered only while no model can be asked. Answers are cards, right to left, in columns or left to right.

Mac files: MAC/Sources/SwanSinger/ScriptsView.swift, MAC/Sources/SwanCore/Scripts.swift, MAC/Sources/SwanCore/Translator.swift, MAC/Sources/SwanSinger/ColumnsView.swift

Seen in the port: client/src/app/swan/scripts/ (scripts.screen.ts, scripts.store.ts, scripts-table.ts, script-tiles, script-tile, picked-scripts, script-actions, script-translator.ts, google-translation.ts, translator-heat.component.ts, script-answers, answer-card) and the backend backend/Services/Swan/Respeller.cs, Icu.cs, LetterTables*.cs, LetterMarks.cs, RespellHints.cs, SwanGoogle.cs. The Mac's 58 script ids less the three that only translate (Hani, Jpan, Latn) are the 55 in RESPELLING_SCRIPTS of engine/own-names.ts. Scripts.swift, Translator.swift, ScriptsView.swift, ColumnsView.swift and the letter tables have no commit after the cut. The Mac branch origin/v04-lettertables is an old one of 23 December and not part of main.

Building notes: Nothing.

New port files: 

Changed port files: 

Cannot be the same: Already settled in the port: the Mac respells with Apple's own spelling of a script, the port with Windows' ICU through the backend and the same letter tables of its own, so a few respellings differ by a letter. Claude Code and OpenCode take no temperature, and the card says so.

## Piece text-9: Tape screen: OpenClaw transcripts and the agent's own run

State in the port: has it. Size: small. Needs: nothing

On the Mac: Builds a made-up agent transcript: OpenClaw examples as they come or set in a world of the Dossier, and the agent's own run for every white box world as an ordered list of tool calls in one of three naming styles. Output as text, JSON or cards, own names and numbers kept, faulty tool input pointed out.

Mac files: MAC/Sources/SwanSinger/TapeView.swift, MAC/Sources/SwanCore/TapeRun.swift, MAC/Sources/SwanCore/TapeTypes.swift, MAC/Sources/SwanCore/TapeWorld.swift

Seen in the port: client/src/app/swan/tape/ (tape.screen.ts, tape.store.ts, tape-shelf.ts, tape-world.ts, tape-fill.ts, tape-form.ts, tape-form.component.ts, tape-rows.component.ts, tape-run.ts, tape-run-example.ts, tape-run-form.component.ts, tape-presets.component.ts, tape-output.component.ts), each header naming the part of TapeView.swift, TapeRun.swift, TapeTypes.swift or TapeWorld.swift it was ported from. Kept under tape.mine and tape.place. The Mac's last commit to these files is 587f7ef of 25 December; its three features (a run's answer has a source, stray commas pointed out, a late field cannot write into another call) are in tape-run.ts and tape-rows.component.ts (inputProblem).

Building notes: Nothing in tape/. The only difference is the order of worlds it is handed, which is the second piece.

New port files: 

Changed port files: 

Cannot be the same: 

## Piece text-10: Small codes as steps: small qr, data matrix, aztec, micro qr, barcode

State in the port: has it. Size: small. Needs: nothing

On the Mac: Five scannable codes drawn in block characters, as names on the board and steps in a chain, beside the engine's own qr code.

Mac files: MAC/Sources/SwanCore/ScanCodes.swift, MAC/Sources/SwanCore/MicroQR.swift, MAC/Sources/SwanCore/DataMatrix.swift

Seen in the port: client/src/app/swan/board/scan-codes.ts lists code:small-qr, code:data-matrix, code:aztec, code:micro-qr and code:barcode with the Mac's notes and settings word for word; the drawing is in board/codes/ (qr-code.ts, micro-qr.ts, data-matrix.ts, data-matrix-words.ts, aztec.ts, aztec-bits.ts, barcode.ts, reed-solomon.ts, squares.ts). ScanCodes.swift, MicroQR.swift and DataMatrix.swift have no commit after the cut.

Building notes: Nothing.

New port files: 

Changed port files: 

Cannot be the same: Already settled: the Mac lets the system draw QR, Aztec and Code 128; the port has encoders of its own in board/codes/.

## Piece text-11: Transforms for assistants

State in the port: has it. Size: small. Needs: The engine file piece

On the Mac: On the Mac an assistant lists the transforms (tool transforms, with a search) and runs a text through a chain (tool transform) and gets the exact result. The code did not change after the cut; the three new ids reach it through the engine file.

Mac files: MAC/Sources/SwanSinger/AssistantDesk.swift, MAC/Sources/SwanCore/AssistantTools.swift

Seen in the port: electron/text-tools.cjs (createTextTools: list with query and group, run with up to 20 steps and a length limit), called from electron/local-control.js lines 516 and 517 as text_transforms and text_transform, described in mcp/catalog.cjs lines 80 and 81. It reads the same client/public/engine/dash-engine.js.

Building notes: Nothing beyond the first piece. After the file is replaced, text_transforms lists ambiguous, emojihide and emojizip by itself.

New port files: 

Changed port files: 

Cannot be the same: The names differ (text_transforms and text_transform against transforms and transform), and the port's tool does not run the app's own names (scripts, small codes); the Mac's does not either.

## Piece text-12: A model's problem says whether nobody was there or the answer was empty

State in the port: lacks it. Size: small. Needs: The librarian piece of the Library area

On the Mac: The only change to DashEngine.swift after the cut: EngineError got a cause, unreached or empty (4bc9ec1). Nothing in the text tools reads it. It is set where a model is asked (LocalModels.swift, OpenCodeClient.swift, SubscriptionTools.swift, Answering.swift) and read by the librarian (LibrarianCall.swift).

Mac files: MAC/Sources/SwanCore/DashEngine.swift, MAC/Sources/SwanCore/Answering.swift, MAC/Sources/SwanCore/LibrarianCall.swift

Seen in the port: client/src/app/swan/contracts/result.ts, ProblemCode, has off, busy, moved, closed, signed-out, slow, reloaded, cancelled, use-send and unsaved, nothing for unreached or empty. electron/swan/server-answer.cjs line 89 and opencode-plain.cjs line 179 throw 'sent an empty reply' without a code.

Building notes: Belongs to the builders of Models and the Library's librarian, listed here only because the type lives in DashEngine.swift. Add 'unreached' and 'empty' to ProblemCode in contracts/result.ts (a contract change, through the lead) and give them with fail(sentence, code) in electron/swan/server-answer.cjs, server-calls.cjs, opencode-plain.cjs and claude-plain.cjs where the Mac sets the cause. Only worth doing together with the librarian, which is its one reader.

New port files: 

Changed port files: client/src/app/swan/contracts/result.ts, electron/swan/server-answer.cjs, electron/swan/opencode-plain.cjs, electron/swan/claude-plain.cjs

Cannot be the same: 

## Shared files

client/public/engine/dash-engine.js
client/src/app/swan/kit/exact-text.component.ts
client/src/app/swan/kit/emoji.ts
client/src/app/swan/core/token-families.json
client/src/app/swan/contracts/result.ts
client/src/app/swan/dossier/worlds.ts
client/src/app/swan/dossier/dossier.store.ts
docs/swan-layout-contracts.md
CHANGELOG.md
README.md
NOTICE

## Open questions of the mapper

- The Mac's main branch is behind the port on Tags: the rework of 28 December is only on origin/claude/tags-tool-fix (0827e75), which by its own changelog was never compiled or tested. Should somebody merge it on the Mac, so that both apps share one token-families.json again?
- The engine file is shared with the standard layout's Tools page and with text_transform for connected agents. Replacing it gives all three the new transforms at once. Is that wanted, or should the standard layout stay at 196?
- Where should the fflate notice go in the port: NOTICE at the top, or client/public/engine/LICENSE.txt beside the engine file?
- Nobody has tried whether the invisible characters of hide in emoji and zipped fruit survive the port's way into the Arena page. I only read code and ran nothing.
- The Mac checkout in the scratchpad has Windows line ends in its working files. Any builder who copies a data file from it (the engine file above all) has to take the git blob, not the file on disk.
- The port's tests and its CHANGELOG.md are git-ignored and live only on this computer's disk, so a builder's new tests and changelog entry do not travel with a push.