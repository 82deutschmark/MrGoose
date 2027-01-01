'use strict';
/*
 * Author: Claude Mythos 5.2 (first version Claude Opus 5.6, 27-Dec-2026)
 * Date: 31-Dec-2026
 * PURPOSE: The menus of the Arena's form: adds a surface and sets its site and action, and sets a box that is a menu. Those
 *          menus ignore scripted clicks, so each step is one real click behind the guard of arena-page.js. A page that is still
 *          drawing itself can lose a click or bring a menu's options late, so adding a surface is tried up to three times, and
 *          what an earlier go left half made is finished and not left behind.
 *          Ported from Swan Singer's ArenaPageMenus.swift as it stood at its commit f2ee593. Copyright (c) 2026 Mark Barney,
 *          MIT License; see NOTICE.
 * SRP/DRY check: Pass - finding the menus and guarding the clicks is arena-page.js. MrGoose's pageOperation 'choose' uses
 *          scripted events in the page's own world and stays with the standard layout.
 */
const { fail } = require('./problem.cjs');

const ROUNDS = 3;

/** Sets one menu of the surface that was named last. Null when it is set, else the middle of a sentence that says why not. */
async function choose(page, text, menu) {
  const closed = await page.press('menu', [menu, text]);
  if (closed.set === true) return null;
  if (!closed.at) return `its ${menu} menu could not be reached`;
  if (!closed.hit) return `the click did not reach its ${menu} menu`;
  // The page's menus let the first release after opening pass, to tell a click from a drag. Whether that was the one that
  // opened the menu depends on how fast it was drawn, so a choice that was not taken is clicked once more.
  let trouble = '';
  for (let round = 1; round <= 3; round += 1) {
    const open = await page.press('option', [menu, text]);
    if (open.set === true) return null;
    if (open.opened !== true) { trouble = `its ${menu} menu did not open`; break; }
    if (!open.at) { trouble = `its ${menu} menu does not offer ${text}`; break; }
    if ((await page.ask('chosen', [menu, text, round < 3 ? 350 : 4000])).set === true) return null;
    trouble = open.hit ? `its ${menu} menu did not take ${text}` : `the click did not reach ${text} in its ${menu} menu`;
  }
  // The page may have taken it all the same, a moment later than it was asked.
  if ((await page.ask('chosen', [menu, text, 0])).set === true) return null;
  await page.ask('shut');
  return trouble;
}

/**
 * Adds a surface and sets its menus. With a warning when the surface is there but its menus are left to the operator.
 * Between two goes an open menu is closed and the form is waited for until it stands still. A page that was left or loaded
 * again ends it there: the call's hold on the page (page-work.cjs) refuses the next step.
 */
async function addSurface(page, { service, place, action }) {
  const act = action || place;
  for (let round = 1; ; round += 1) {
    const made = await page.ask('add', [true, round > 1], 30000);
    const trouble = made.problem ? null : await choose(page, service, 'site') ?? await choose(page, act, 'action');
    if (!made.problem && !trouble) return { form: await page.get('grown'), added: made.added };
    if (round < ROUNDS) {
      await page.ask('shut');
      await page.ask('settled', [], 20000);
      continue;
    }
    if (made.problem) throw fail(made.problem);
    return {
      form: await page.get('form'), added: made.added,
      warning: `${made.added > 0 ? `Surface ${made.added}` : 'A surface'} was added, but ${trouble}; on the page, choose ${service} as its site and ${act} as its action.`,
    };
  }
}

/** Sets a box that is a menu, such as a document's role. Null, or a whole sentence. */
async function setChoice(page, field, text) {
  if ((await page.ask('work', [field.key])).set !== true) return `${field.label} is no longer on the page.`;
  const name = field.key.slice(field.key.indexOf('-') + 1).replace(/^field-/, '');
  const trouble = await choose(page, text, `field-${name}`);
  return trouble && `${field.label} was not set to ${text}, because ${trouble.replaceAll('field-', '')}.`;
}

module.exports = { addSurface, setChoice };
