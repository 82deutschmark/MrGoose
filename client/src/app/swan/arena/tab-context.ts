/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What a model may see of an Arena tab when a question about its scenario is asked: the brief, what the page shows, the boxes
 *          with what is wrong in them, and the last result. It reads what the tab holds already and asks nobody for anything.
 * SRP/DRY check: Pass - ArenaContext.swift. The wording of brief and boxes is core/form-help.ts; what was sent before is the chat's.
 */
import type { AttachmentKind, ChatAttachment, FormProblem } from '../contracts';
import { briefOf } from '../core/brief-text';
import { boxesText, briefText } from '../core/form-help';
import { storyOf } from '../core/past-layout';
import { formProblems } from '../core/surfaces';
import type { ArenaTab } from './arena-tab';

/** What the Arena would refuse in the form on the page. */
function problemsOf(tab: ArenaTab): FormProblem[] {
  const form = tab.form(), scenario = tab.scenario();
  return tab.pageMatches() && form?.fields.length && scenario ? formProblems(form, scenario) : [];
}

const MAKERS: Record<AttachmentKind, (tab: ArenaTab) => ChatAttachment | null> = {
  brief(tab) {
    const scenario = tab.scenario();
    return scenario && { kind: 'brief', name: 'Brief', text: briefText(briefOf(scenario), scenario) };
  },
  page(tab) {
    const seen = tab.seen();
    if (!seen || !(seen.model || seen.text)) return null;
    const parts = [seen.model && `The model under test on the page: ${seen.model}`, seen.text && `What the page shows now:\n${seen.text}`];
    return { kind: 'page', name: seen.text ? 'The page' : 'Model under test', text: parts.filter(Boolean).join('\n\n') };
  },
  /** The form as it is now, how to fill it, and what is wrong with it. */
  boxes(tab) {
    const form = tab.form(), scenario = tab.scenario();
    if (!tab.pageMatches() || !form?.fields.length || !scenario) return null;
    const count = form.fields.length;
    return { kind: 'boxes', name: count === 1 ? '1 box' : `${count} boxes`, text: boxesText(form, scenario, problemsOf(tab), field => tab.texts.textOf(field)) };
  },
  result(tab) {
    const newest = tab.newestHere(), detail = newest && tab.detailOf(newest.summary.id);
    return newest && detail && { kind: 'result', name: 'Last result', text: `My last attempt:\n${storyOf(newest.summary, detail)}` };
  },
};

/** In the order a question has them. */
const ORDER: AttachmentKind[] = ['brief', 'page', 'boxes', 'result'];

export function attachmentsOf(tab: ArenaTab, kinds: AttachmentKind[]): ChatAttachment[] {
  return ORDER.filter(kind => kinds.includes(kind)).flatMap(kind => MAKERS[kind](tab) ?? []);
}
