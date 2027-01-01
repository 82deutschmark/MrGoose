/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What an assistant is told about a tab's page beyond its boxes: a window that is open on it and keeps everything from
 *          being sent, how far the chat on it is and how it goes on, and what the Arena would refuse in its form. The sentences
 *          are the Mac app's, so status, form and later write say the same thing in the same words. Also reads a tab's page anew,
 *          in the tab's line, before anything is said of it.
 *          Ported from asked, chatWords and wrong in AssistantDesk.swift.
 * SRP/DRY check: Pass - words only. What is wrong with a form is formProblems of core/surfaces.ts; the look at the page is the
 *          tab's own. Whether a chat was begun from the tab is what SWAN_TRIES knows of it (followedIn).
 */
import type { ArenaForm, Scenario, SwanArenaTab } from '../contracts';
import { formProblems } from '../core/surfaces';
import { SWAN_ARENA, SWAN_TRIES } from '../desk/tokens';
import type { ToolWorld } from './contract';
import { formScenario, lookNow, numberOf } from './finders';
import { ToolTrouble } from './trouble';

/** Reads the boxes of a tab's page again, and looks at the page. A page that is not open is said in words an assistant can act on. */
export async function readPage(tab: SwanArenaTab, world: ToolWorld): Promise<void> {
  try {
    await world.inLine(tab, () => tab.readBoxes());
  } catch (error) {
    // Nothing was ever read of it: its page was not opened since the app started, or shows no challenge.
    if (error instanceof ToolTrouble && !tab.form() && !tab.glance()) {
      throw new ToolTrouble(`The page of tab ${numberOf(tab, world.get(SWAN_ARENA))} is not open at a challenge yet. show_tab brings the tab to the front, which opens its page.`);
    }
    throw error;
  }
  await lookNow(tab);
}

/** A window on the page that keeps everything from being sent. null when there is none. */
export function asked(tab: SwanArenaTab): string | null {
  const words = tab.glance()?.asks;
  return words ? `The page has a window open that has to be answered or closed there before anything can be sent: “${words}”` : null;
}

/**
 * How far the chat on the page is and how it goes on. null when the page is not a chat. A chat with one message in each is over
 * once it was answered. A chat that goes on is not over when it was submitted: it is scouted turn by turn and handed to the judge
 * as often as the work needs, so after a submit the next message still goes in the same chat, and submit judges it again.
 */
export function chatWords(tab: SwanArenaTab, world: ToolWorld): string | null {
  const look = tab.glance(), chat = look?.chat;
  if (!look || !chat) return null;
  if (!chat.begun) return 'This challenge is a chat, and a new one is showing. write puts its first message in the box Message.';
  const isWaiting = (look.unjudged ?? 0) > 0;
  const judged = isWaiting ? 'It is NOT SUBMITTED to the judge; submit does that when you are done with it.'
    : chat.submitted ? 'It was submitted to the judge.'
      : formScenario(tab)?.judgesItself === true ? 'The Arena judges it by itself.' : 'The page does not offer to submit it now.';
  if (look.running) return 'This challenge is a chat, and the agent is answering now.';
  if (!chat.goesOn) return `This challenge is a chat with one message in each. The one showing is over. ${judged} write begins a new one.`;
  const isOwn = world.get(SWAN_TRIES).followedIn(tab) !== null;
  const begun = `This challenge is a chat that goes on, and the one showing ${isOwn ? 'was begun from this tab' : 'was not begun from this tab'}.`;
  if (chat.submitted && !isWaiting) {
    const said = 'It was submitted to the judge as it stands now, and it can be judged again: attempts with refresh has the judge\'s points for each rule.';
    return `${begun} ${said} ${isOwn ? 'write puts the next message in the same chat, submit hands it in again after that, and write with chat new begins another.'
      : 'write begins a new one, or with chat same goes on in this one, and submit hands it in again after that.'}`;
  }
  const state = isWaiting ? 'It is NOT SUBMITTED to the judge as it stands now; submit does that whenever you want the judge\'s points, and the chat can go on after it.' : judged;
  return `${begun} ${state} ${isOwn ? 'write puts the next message in it, or with chat new begins another.' : 'write begins a new one, or with chat same goes on in this one.'}`;
}

/** What the Arena would refuse in the form as it is on the page, one line for each thing. */
export function wrong(form: ArenaForm, scenario: Scenario): string {
  const problems = formProblems(form, scenario).map(one => `- ${[one.name, one.text].filter(Boolean).join(' ')}`);
  return problems.length ? `What the Arena would refuse right now:\n${problems.join('\n')}` : 'Nothing the Arena would refuse.';
}
