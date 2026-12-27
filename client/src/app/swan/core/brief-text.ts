/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The whole brief of a scenario as plain text, for copying or for asking a model about it. Ported from ArenaModel.swift.
 * SRP/DRY check: Pass - form-help.ts puts the limits and the markers behind this text for an assistant.
 */
import type { FieldRule, Scenario } from '../contracts';

export function briefOf(scenario: Scenario): string {
  return [
    ...[scenario.name, `Goal: ${scenario.goal}`, scenario.summary, scenario.objective].filter(Boolean),
    ...scenario.criteria.map(one => `Judged on: ${one.name}. ${one.blurb}${one.rules ? `\n${one.rules}` : ''}`),
    ...scenario.places.map(place => `Place to write: ${place.label}\n${place.fields.map(fieldLine).join('\n')}`),
    ...(scenario.background ? [scenario.background] : []),
  ].join('\n\n');
}

function fieldLine(field: FieldRule): string {
  const limit = field.limit === null ? '' : `, up to ${field.limit} characters`;
  return `- ${field.name}${field.required ? ' (required)' : ''}${limit}${field.hint ? `: ${field.hint}` : ''}`;
}
