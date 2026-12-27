/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The operator's hand on the picture of an Arena page: where on the page a point of the picture is, what a key means there,
 *          and one line in which everything goes on in order. Moves and turns of the wheel that wait are put together, so a slow page
 *          is not flooded. Only events the operator made by hand are taken.
 * SRP/DRY check: Pass - turning events into PageInput and nothing else. What may pass is decided in electron/swan/input-guard.cjs.
 */
import type { Answer, Done, InputModifiers, PageInput, Problem } from '../contracts';
import { isProblem } from './page-jobs';

export interface PagePoint { x: number; y: number; }
interface Size { width: number; height: number; }

/** A point of the window as a point of the page, or null beside the picture. */
export function pointOn(box: { left: number; top: number } & Size, page: Size, at: { clientX: number; clientY: number }): PagePoint | null {
  if (!box.width || !box.height) return null;
  const x = (at.clientX - box.left) / box.width, y = (at.clientY - box.top) / box.height;
  return x < 0 || y < 0 || x >= 1 || y >= 1 ? null : { x: x * page.width, y: y * page.height };
}

type Held = Pick<MouseEvent, 'ctrlKey' | 'shiftKey' | 'altKey'>;
export const modifiersOf = (event: Held): InputModifiers => ({ ctrl: event.ctrlKey, shift: event.shiftKey, alt: event.altKey });

const BUTTONS = ['left', 'middle', 'right'] as const;
export function mouseInput(type: 'down' | 'up', event: MouseEvent, at: PagePoint): PageInput | null {
  const button = BUTTONS[event.button];
  return button ? { type, ...at, button, clicks: Math.max(1, event.detail), modifiers: modifiersOf(event) } : null;
}

/** Keys that only change other keys, and Tab, which leads on to the next thing in the app. */
const OURS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'Tab', 'Dead', 'Process', 'Unidentified', 'CapsLock']);
/** With Ctrl these mean something in a text box. Every other one is a shortcut of the app. Paste comes as text. */
const EDITING = new Set(['a', 'c', 'x', 'y', 'z']);

/** What a key means on the page: nothing for one that stays with the app. A letter is typed as text, once, when its key goes down.
 *  The space bar is both a key, which works on buttons and ticks, and a letter. */
export function keyInputs(event: KeyboardEvent): PageInput[] {
  const { key, code } = event, isTyping = event.getModifierState('AltGraph') || (!event.ctrlKey && !event.altKey);
  if (event.isComposing || event.metaKey || OURS.has(key)) return [];
  const isDown = event.type === 'keydown', isLetter = [...key].length === 1, isTyped = isLetter && isTyping;
  const text: PageInput[] = isTyped && isDown ? [{ type: 'text', text: key }] : [];
  if (isTyped && key !== ' ') return text;
  const isPassed = isLetter ? isTyped || (event.ctrlKey && !event.altKey && EDITING.has(key.toLowerCase())) : !/^F\d+$/.test(key);
  return isPassed ? [{ type: isDown ? 'keydown' : 'keyup', key, code, modifiers: modifiersOf(event) }, ...text] : [];
}

/** Everything in order, one call at a time. */
export class InputLine {
  private waiting: PageInput[] = [];
  private isPassing = false;

  /** `failed` hears why something was not passed on; what waited is let go then. */
  constructor(private readonly pass: (events: PageInput[]) => Promise<Answer<Done>>, private readonly failed: (problem: Problem) => void) {}

  add(event: PageInput): void {
    const last = this.waiting.at(-1);
    if (event.type === 'move' && last?.type === 'move') this.waiting.pop();
    if (event.type === 'wheel' && last?.type === 'wheel') {
      this.waiting.pop();
      event = { ...event, dx: event.dx + last.dx, dy: event.dy + last.dy };
    }
    if (event.type === 'text' && last?.type === 'text') { this.waiting.pop(); event = { type: 'text', text: last.text + event.text }; }
    this.waiting.push(event);
    void this.go();
  }

  clear(): void { this.waiting = []; }

  private async go(): Promise<void> {
    if (this.isPassing) return;
    this.isPassing = true;
    try {
      while (this.waiting.length) {
        const events = this.waiting.splice(0, 200), answer = await this.pass(events);
        if (!isProblem(answer)) continue;
        this.clear();
        // The mouse only went over the page while something else was being done there.
        if (answer.code !== 'busy' || events.some(event => event.type !== 'move')) this.failed(answer);
      }
    } finally { this.isPassing = false; }
  }
}
