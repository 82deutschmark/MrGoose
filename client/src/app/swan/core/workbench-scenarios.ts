/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: Which scenario an attempt belongs to, so that a scenario has one id whether it became known from the page, from saved
 *          results or because its challenge was opened. The page has the code in front of the scenario's name, as in
 *          "WB1S3 - {its name}". A saved result may have an id of another kind and only the name, and a scenario may have a name
 *          and no code at all; then the name tells that two are the same. Ported from the scenario part of Librarian.swift.
 * SRP/DRY check: Pass - values only. Sorting the attempts of each scenario is workbench-sort.ts; keeping a scenario is
 *          workbench-filing.ts.
 */
import type { ChallengeSlug, KnownScenario, PastAttempt, ScenarioRef } from '../contracts';
import { compareExactly } from './characters';
import { scenarioId } from './workbench-values';

/** What a scenario is called when neither a code nor a name is known. */
const NOT_KNOWN = 'Not known';

const trimmed = (text: string): string => text.replace(/^[ \t]+|[ \t]+$/g, '');
/** The challenge and the name without capitals: two scenarios with the same one are the same, or share a name. */
const nameOf = (one: KnownScenario): string => `${one.ref.challenge}/${one.title.toLowerCase()}`;
const hasCode = (one: KnownScenario): boolean => one.ref.code !== one.title && one.title !== '';

/** From a scenario's name on the Arena, when it has its code in front. Null when it has none. */
function coded(name: string, challenge: ChallengeSlug): KnownScenario | null {
  const parts = name.split(' - ');
  if (parts.length < 2 || !parts[0] || parts[0].includes(' ')) return null;
  return { ref: { challenge, code: parts[0] }, title: parts.slice(1).join(' - ') };
}

/**
 * Scenarios that are here a second time, by id, with the one that each really is: one that was made by its name alone, although
 * saved results had given that name an id already.
 */
export function doubleScenarios(known: readonly KnownScenario[]): Map<string, ScenarioRef> {
  const withCode = new Map<string, KnownScenario[]>();
  for (const one of known) if (hasCode(one)) withCode.set(nameOf(one), [...(withCode.get(nameOf(one)) ?? []), one]);
  const twice = new Map<string, ScenarioRef>();
  for (const one of known) {
    const same = withCode.get(nameOf(one));
    if (one.ref.code === one.title && same?.length === 1) twice.set(scenarioId(one.ref), same[0].ref);
  }
  return twice;
}

/** The one id that each of these goes by: its own when that is known already, or else that of the one with the same name. */
function settled(told: readonly KnownScenario[], known: readonly KnownScenario[]): ScenarioRef[] {
  const isKnown = new Set(known.map(one => scenarioId(one.ref))), twice = doubleScenarios(known);
  // For each name, the scenario that has a code, unless several share that name, and the one here already that has none.
  const codes = new Map<string, ScenarioRef | null>();
  for (const one of [...known, ...told]) {
    if (!hasCode(one)) continue;
    const name = nameOf(one), there = codes.get(name);
    codes.set(name, there === undefined || (there !== null && scenarioId(there) === scenarioId(one.ref)) ? (there ?? one.ref) : null);
  }
  const plain = new Map<string, ScenarioRef>();
  for (const one of known) if (one.ref.code === one.title && !plain.has(nameOf(one))) plain.set(nameOf(one), one.ref);
  return told.map(one => {
    const ref = isKnown.has(scenarioId(one.ref)) ? one.ref : (hasCode(one) ? plain.get(nameOf(one)) : codes.get(nameOf(one))) ?? one.ref;
    return twice.get(scenarioId(ref)) ?? ref;
  });
}

/** The attempts by scenario, in a fixed order. `known` are the scenarios the workbench has. */
export function scenariosOfAttempts(attempts: readonly PastAttempt[], known: readonly KnownScenario[]): { scenario: KnownScenario; attempts: PastAttempt[] }[] {
  const told = attempts.map((attempt): KnownScenario => {
    const { summary } = attempt, title = trimmed(summary.title);
    const code = [trimmed(summary.scenario), title].find(Boolean) ?? NOT_KNOWN;
    return coded(title, attempt.challenge) ?? { ref: { challenge: attempt.challenge, code }, title };
  });
  const refs = settled(told, known), groups = new Map<string, { ref: ScenarioRef; title: string; attempts: PastAttempt[] }>();
  attempts.forEach((attempt, at) => {
    const id = scenarioId(refs[at]), group = groups.get(id) ?? { ref: refs[at], title: '', attempts: [] };
    group.attempts.push(attempt);
    if (!group.title) group.title = told[at].title;
    groups.set(id, group);
  });
  return [...groups].sort(([one], [two]) => compareExactly(one, two)).map(([, group]) => ({ scenario: { ref: group.ref, title: group.title }, attempts: group.attempts }));
}

/**
 * A scenario of a challenge that was opened, under the same code that its attempts will get. `known` are those the workbench has:
 * saved results may have given this one an id that its name on the Arena does not tell.
 */
export function scenarioNamed(name: string, challenge: ChallengeSlug, known: readonly KnownScenario[] = []): KnownScenario {
  const said = trimmed(name), one = coded(said, challenge) ?? { ref: { challenge, code: said }, title: said };
  const ref = settled([one], known)[0];
  return scenarioId(ref) === scenarioId(one.ref) ? one : known.find(other => scenarioId(other.ref) === scenarioId(ref)) ?? one;
}

/**
 * The scenarios of a challenge that was opened, by their names on the Arena, that the workbench does not have yet or has under
 * another name. Empty when there is nothing to learn. Write them with writeBatch({ scenarios }).
 */
export function scenariosToLearn(names: readonly string[], challenge: ChallengeSlug, known: readonly KnownScenario[]): KnownScenario[] {
  const isThere = (one: KnownScenario) => known.some(other => scenarioId(other.ref) === scenarioId(one.ref) && other.title === one.title);
  return names.map(name => scenarioNamed(name, challenge, known)).filter(one => !isThere(one));
}

/**
 * The names of scenarios that go by an id of another kind in the workbench, by that id: they were sorted from saved results before
 * their challenge was opened, and the Arena knows them only by their name. None where two scenarios of a challenge share it.
 */
export function onlyNames(known: readonly KnownScenario[]): Map<string, string> {
  const named = new Map<string, KnownScenario[]>();
  for (const one of known) if (hasCode(one)) named.set(nameOf(one), [...(named.get(nameOf(one)) ?? []), one]);
  return new Map([...named.values()].filter(same => same.length === 1).map(([one]) => [scenarioId(one.ref), one.title]));
}
