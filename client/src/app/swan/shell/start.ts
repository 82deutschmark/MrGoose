/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Starts the Swan Singer layout, or the Compare window, in place of the standard app. main.ts loads this file only when
 *          one of them is wanted, so nothing of swan/ is in the first bundle and the standard layout's stores never run
 *          beside these.
 * SRP/DRY check: Pass - puts the right element on the page and starts its root. Which one is wanted is main.ts's to decide.
 */
import { bootstrapApplication } from '@angular/platform-browser';
import { WINDOW_LOADERS } from './registered';
import { showStartFailed } from './start-failed';

export async function startSwan(which: 'layout' | 'compare'): Promise<void> {
  if (which === 'layout') {
    // a missing or broken file must end at the way back to the standard layout too, not at an empty window
    try {
      const [{ SwanRoot }, { swanConfig }] = await Promise.all([import('./swan-root.component'), import('./swan.config')]);
      place('swan-root');
      await bootstrapApplication(SwanRoot, swanConfig);
    } catch (error) {
      console.error(error);
      showStartFailed(window.mrgooseSwan?.layout);
    }
    return;
  }
  const { root, config } = await WINDOW_LOADERS.compare();
  place('swan-compare-root');
  await bootstrapApplication(root, config);
}

/** index.html has only the standard layout's element. */
function place(selector: string): void {
  document.querySelector('app-root')?.replaceWith(document.createElement(selector));
}
