/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Starts the window. The standard layout (App) unless the desktop app says that the Swan Singer layout is on, or
 *          this is that layout's Compare window; those two come from app/swan/shell/start.ts, loaded only then.
 * SRP/DRY check: Pass - only the choice. What each layout needs is in its own configuration.
 */
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

/** A plain browser, an older desktop app and a problem all mean the standard layout. */
async function chosen(): Promise<'standard' | 'layout' | 'compare'> {
  if (window.mrgooseSwanCompare) return 'compare';
  const choice = await window.mrgooseSwan?.layout.get();
  return choice && 'swan' in choice && choice.swan ? 'layout' : 'standard';
}

const standard = () => bootstrapApplication(App, appConfig);

async function start(): Promise<unknown> {
  const layout = await chosen();
  if (layout === 'standard') return standard();
  let swan: typeof import('./app/swan/shell/start');
  try { swan = await import('./app/swan/shell/start'); }
  catch (err) {
    if (layout === 'compare') throw err;
    // its files are missing or broken: better the standard layout, where Settings can turn this one off, than an empty window
    console.error(err);
    return standard();
  }
  return swan.startSwan(layout);
}

start().catch((err) => console.error(err));
