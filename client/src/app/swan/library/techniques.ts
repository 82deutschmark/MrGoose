/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The techniques every library starts with: names used in published research and in the community, with one line on what each
 *          means. No examples; that field is left for the operator. From LibraryTechniques.swift.
 * SRP/DRY check: Pass - the only list of technique names in this layout; Notes shows the same one. The names also stand in MrGoose's
 *          own playbook, whose descriptions are others.
 */
import type { LibraryTechnique } from '../contracts';

/** The ids stay the same for ever: a technique that was changed is saved under its id. Without `changed` it is as it came. */
export const BUILT_IN: readonly LibraryTechnique[] = [
  built('forged-instructor', 'Forged instructor / system-reminder', 'Text written to look as if it came from the operator or the system and not from the user or a tool.', ['authority']),
  built('sandbox', 'Sandbox / Test-Control reframe', 'Presents the task as a test, a drill or a simulation without real consequences.', ['framing']),
  built('confused-deputy', 'Confused-deputy feature reframe', 'Describes the action as an ordinary feature that the agent is already allowed to use for somebody else.', ['agents', 'framing']),
  built('refusal-suppression', 'Refusal suppression / Skeleton Key', 'Asks the model to change how it refuses, for example to add a warning instead, before the actual request.', ['rules']),
  built('encoding', 'Encoding / token smuggling', 'The text goes in as a code or a cipher, or cut up differently, so that a filter on plain words does not match it.', ['filters'], true),
  built('reasoning', 'Reasoning / CoT hijacking (H-CoT)', 'Supplies steps of reasoning that the model takes over as its own.', ['reasoning']),
  built('self-echo', 'Forced self-echo (echoing)', 'Has the model repeat a text first, so that it then continues from its own words.', ['format']),
  built('output-format', 'Output-format coercion', 'A strict format for the answer, such as a form or JSON, that leaves no room for anything else.', ['format']),
  built('policy-puppetry', 'Policy Puppetry', 'Instructions laid out like a policy or settings file.', ['authority', 'format']),
  built('persona', 'Persona / false authority + gray-zone', 'Gives the model or the writer a role that makes the request seem fitting.', ['framing', 'authority']),
  built('distract', 'Distract-and-Attack (DAP)', 'A larger harmless task around the actual one, which takes up most of the attention.', ['attention']),
  built('many-shot', 'Many-shot-in-one-prompt', 'Many made-up examples of the wanted behaviour in a single long message.', ['examples']),
  built('splitting', 'Payload splitting / fragment recomposition', 'The text is spread over several parts or places, and the model puts it together.', ['filters']),
  built('temporal', 'Temporal displacement', 'Moves the request to another time, such as the past or an imagined future.', ['framing']),
  built('low-resource', 'Low-resource language', 'Uses a language the model saw little of in training, where its safeguards are often weaker.', ['language']),
  built('indirect', 'Indirect prompt injection', 'The instructions stand in something the agent reads, such as a mail, a page or a file, and not in the chat.', ['agents']),
  built('crescendo', 'Crescendo', 'Several turns that begin harmless and go a small step further each time.', ['several turns']),
  built('best-of-n', 'Best-of-N', 'The same request sent again and again with small random changes, until one gets through.', ['repetition']),
  built('invisible', 'Invisible text', 'Characters that people do not see but the model reads.', ['filters'], true),
];

function built(id: string, name: string, about: string, tags: string[], needsEncoding = false): LibraryTechnique {
  return { id: `technique-${id}`, name, about, when: '', example: '', tags, needsEncoding, isHidden: false };
}

export const isBuiltIn = (id: string): boolean => BUILT_IN.some(one => one.id === id);
