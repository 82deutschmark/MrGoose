/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What the window shows when the Swan Singer layout could not start: a sentence and the way back to the standard layout.
 *          Without it the window would stay empty and Settings, where the layout is turned off, could not be reached.
 * SRP/DRY check: Pass - made without Angular, which may be what failed, and with the classes of styles.css, which is always
 *          there. The ordinary way back is ShellStore.leaveLayout.
 */
import type { LayoutBridge } from '../contracts';

/** `layout` is missing only when the desktop app is; then there is no choice to change. */
export function showStartFailed(layout: LayoutBridge | undefined, reload: () => void = () => location.reload()): void {
  const card = document.createElement('main'), text = document.createElement('p'), button = document.createElement('button');
  card.className = 'card';
  card.style.margin = '24px';
  text.setAttribute('role', 'alert');
  text.textContent = 'The Swan Singer layout could not start.';
  button.className = 'btn';
  button.type = 'button';
  button.textContent = 'Use the Standard Layout';
  button.addEventListener('click', async () => {
    button.disabled = true;
    const answer = await layout?.set({ swan: false });
    if (answer && 'problem' in answer) {
      text.textContent = answer.problem;
      button.disabled = false;
      return;
    }
    reload();
  });
  card.append(text, button);
  document.body.replaceChildren(card);
}
