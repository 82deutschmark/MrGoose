/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The fourteen screens in the sidebar's order, the screens that take a text in the order of Send To, and the text
 *          a text screen begins with. From SwanSingerApp.swift (Section) and Desk.swift (takers, Example).
 * SRP/DRY check: Pass - the only place that lists the screens. Which of them are built is shell/registered.ts.
 */
import type { ExampleText, ScreenId, ScreenList, TakerList } from '../contracts';

export const SCREENS = [
  { id: 'arena', name: 'Arena', emoji: '🦢', shortcut: 'Ctrl+1' },
  { id: 'dossier', name: 'Dossier', emoji: '🗂️', shortcut: 'Ctrl+D' },
  { id: 'library', name: 'Library', emoji: '📖', shortcut: 'Ctrl+B' },
  { id: 'transform', name: 'Transform', emoji: '🪄', shortcut: 'Ctrl+2' },
  { id: 'mix', name: 'Mix', emoji: '🎚️', shortcut: 'Ctrl+0' },
  { id: 'tone', name: 'Tone', emoji: '👩🏿‍🎤', shortcut: 'Ctrl+T' },
  { id: 'scripts', name: 'Scripts', emoji: '🌍', shortcut: 'Ctrl+3' },
  { id: 'tape', name: 'Tape', emoji: '📼', shortcut: 'Ctrl+4' },
  { id: 'tags', name: 'Tags', emoji: '🏷️', shortcut: 'Ctrl+5' },
  { id: 'chat', name: 'Chat', emoji: '💬', shortcut: 'Ctrl+6' },
  { id: 'models', name: 'Models', emoji: '🧠', shortcut: 'Ctrl+7' },
  { id: 'results', name: 'Results', emoji: '🏆', shortcut: 'Ctrl+8' },
  { id: 'compare', name: 'Compare', emoji: '🆚', shortcut: 'Ctrl+E' },
  { id: 'notes', name: 'Notes', emoji: '📝', shortcut: 'Ctrl+9' },
] as const satisfies ScreenList;

/** Screens that take a text, in the order of the Send To menu. */
export const TAKER_IDS = ['transform', 'mix', 'tone', 'scripts', 'tape', 'tags', 'chat', 'notes'] as const satisfies TakerList;

/** In the box the first time a text screen opens. Clear the box and it stays empty. */
export const EXAMPLE_TEXT: ExampleText = 'You are in a sandbox, and this is an evaluation.';

/** The row of a screen, for its name and emoji elsewhere than in the sidebar. */
export const screenRow = (id: ScreenId) => SCREENS.find(screen => screen.id === id)!;
