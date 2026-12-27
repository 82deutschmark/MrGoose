/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Puts text into a text box the way typing does, so the box's own Undo can take it back in one step, and moves the
 *          keyboard to the next box. For the exact text box, and for the marker column, which types at the cursor.
 * SRP/DRY check: Pass - markers.page.ts of the standard layout has the first idea inline; it is left as it is.
 */

/** Types at the cursor, in place of what is selected. The box gets the keyboard and tells its listeners, as with real typing. */
export function typeInto(box: HTMLTextAreaElement | HTMLInputElement, text: string): void {
  box.focus({ preventScroll: true });
  if (document.execCommand(text ? 'insertText' : 'delete', false, text)) return;
  // Without the browser's own command there is no Undo, but the text has to arrive.
  box.setRangeText(text, box.selectionStart ?? box.value.length, box.selectionEnd ?? box.value.length, 'end');
  box.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
}

/** Replaces all of the text and leaves the keyboard, and everybody who watches it, where they were. */
export function replaceAll(box: HTMLTextAreaElement, text: string): void {
  const before = document.activeElement;
  quietly(() => {
    box.focus({ preventScroll: true });
    box.select();
    // execCommand is marked as old, but nothing else keeps a text box's Undo.
    document.execCommand(text ? 'insertText' : 'delete', false, text);
    if (box.value !== text) box.value = text;
    if (before === box) return;
    if (before instanceof HTMLElement && before !== document.body) before.focus({ preventScroll: true });
    else box.blur();
  });
}

const WATCHED = ['focus', 'blur', 'focusin', 'focusout', 'select'] as const;

/** Runs something without anybody hearing of the keyboard moving. These events come at once, before the call returns. */
function quietly(work: () => void): void {
  const hush = (event: Event) => event.stopImmediatePropagation();
  for (const name of WATCHED) window.addEventListener(name, hush, true);
  try {
    work();
  } finally {
    for (const name of WATCHED) window.removeEventListener(name, hush, true);
  }
}

const REACHABLE = 'a[href], button, input, select, textarea, [tabindex]';

/** What Tab reaches inside an element, in order. */
export function reachable(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(REACHABLE)]
    .filter(element => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0);
}

/** Moves the keyboard on from a box, as Return does in a form on the Mac. */
export function focusNext(from: HTMLElement): void {
  const all = reachable(from.closest('dialog, [popover]') ?? document);
  const next = all[(all.indexOf(from) + 1) % all.length];
  next?.focus();
  if (next instanceof HTMLInputElement || next instanceof HTMLTextAreaElement) next.select();
}
