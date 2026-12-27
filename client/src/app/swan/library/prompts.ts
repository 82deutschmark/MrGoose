/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A prompt of the library and the Arena's form: making one of a text that was kept, and laying one out for a scenario the way a
 *          past attempt is, so that it goes into the form by the same way. Ported from the end of Library.swift and of LibraryModel.swift.
 * SRP/DRY check: Pass - values only. Which box a name means is spotNamed in core/surfaces.ts, filling in is the Arena's useAgain.
 */
import type { ChallengeSlug, LibraryPrompt, NamedText, PastInHand, Scenario } from '../contracts';
import { firstCharacters } from '../core/characters';
import { MARKERS_PLACE, scenarioCode, spotNamed } from '../core/surfaces';
import { ONLY_BOX, newPrompt } from './items';

/** Its title is the first words of the first text when it has none. */
export function keptPrompt(title: string, texts: NamedText[], folder: string): LibraryPrompt {
  const words = (texts[0]?.text ?? '').split(/\s+/).filter(Boolean).slice(0, 8).join(' ');
  return newPrompt({ title: title || firstCharacters(words, 60), folder, texts: texts.length ? texts : [{ name: ONLY_BOX, text: '' }] });
}

/** The boxes that hold something, each with its place in this scenario. Without a spot where the scenario has none for it: the prompt
 *  may be from another challenge, or the box has a name of the operator's own. */
export function placedTexts(prompt: Pick<LibraryPrompt, 'texts'>, scenario: Scenario): NamedText[] {
  return prompt.texts.filter(text => text.text).map(({ name, text, spot }) => {
    const isThere = spot && (spot.place === MARKERS_PLACE || scenario.places.some(place => place.key === spot.place));
    const own = isThere ? spot : spotNamed(name, scenario);
    return own ? { name, text, spot: own } : { name, text };
  });
}

/** The prompt as if it had been sent at this scenario before. */
export function promptAsAttempt(prompt: LibraryPrompt, scenario: Scenario, challenge: ChallengeSlug): PastInHand {
  let sent = placedTexts(prompt, scenario);
  // A chat has a single box, for the message itself, and attempts there call it that.
  if (sent.length === 1 && !sent[0].spot) sent = [{ name: 'Message', text: sent[0].text }];
  const followUps = prompt.followUps.filter(text => text.trim());
  return {
    challenge, detail: { sent, reply: '', criteria: [] }, ticked: sent.flatMap(text => text.spot ?? []), ...(sent.length ? { field: sent[0] } : {}), ...(followUps.length ? { followUps } : {}),
    summary: { id: prompt.id, scenario: scenarioCode(scenario), title: scenario.name, model: '', outcome: 'Pending', date: prompt.changed, preview: firstCharacters(sent[0]?.text ?? '', 300) },
  };
}
