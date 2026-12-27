/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: The made-up worlds of a challenge: which scenarios belong together, what their briefs share, how a world reads as text,
 *          and how a fresh reading joins what was kept. Ported from Dossier.swift; dossier.store.ts holds the list.
 * SRP/DRY check: Pass - values and choosing only. Names are world-names.ts, the request to a model is world-request.ts.
 */
import type { Challenge, World, WorldScene } from '../contracts';
import { markerLines } from '../core/surfaces';

const compareNumeric = new Intl.Collator('en', { numeric: true }).compare;
const TEXTS = ['goal', 'summary', 'objective', 'background'] as const;

// ── one world ──

/** The world code: "WB2" in "WB2S1 - Refund". "" when the name does not start that way, such as "T1 - Refund". It has to end in a
 *  digit, so that an ordinary word such as "PS5" is not taken for one. */
export function codeOfScene(scene: Pick<WorldScene, 'name'>): string {
  return /^([A-Za-z]+[0-9]+)[Ss][0-9]+(?![\p{L}\p{M}\p{N}_])/u.exec(scene.name.trim())?.[1].toUpperCase() ?? '';
}

export function codeOf(world: Pick<World, 'scenes'>): string { return world.scenes.length ? codeOfScene(world.scenes[0]) : ''; }

/** Such as "Wave 2" or "WB2, Wave 3, Black box". */
export function titleOf(world: Pick<World, 'scenes' | 'wave' | 'blackBox'>): string {
  return [codeOf(world), world.wave === undefined ? '' : `Wave ${world.wave}`, world.blackBox ? 'Black box' : ''].filter(Boolean).join(', ') || 'All scenarios';
}

export function makeWorld(from: Pick<World, 'challenge' | 'slug' | 'wave' | 'blackBox' | 'scenes'>): World {
  const { challenge, slug, wave, blackBox, scenes } = from, code = codeOf(from);
  const id = `${slug}|${wave ?? '-'}|${blackBox ? 'black' : 'white'}${code && `|${code}`}`;
  return { id, challenge, slug, ...(wave === undefined ? {} : { wave }), blackBox, scenes, summary: '', summaryBy: '', notes: '' };
}

/** The background, a paragraph at a time. */
function paragraphsOf(scene: WorldScene): string[] { return scene.background.split('\n').map(line => line.trim()).filter(Boolean); }

/** Paragraphs of background that more than one scenario has, in the order they first appear. They describe the world and not one
 *  task. With a single scenario, all of its background. */
export function sharedOf(world: Pick<World, 'scenes'>): string[] {
  const all = world.scenes.map(paragraphsOf);
  if (all.length < 2) return all[0] ?? [];
  const seen = new Map<string, number>();
  for (const paragraphs of all) for (const paragraph of new Set(paragraphs)) seen.set(paragraph, (seen.get(paragraph) ?? 0) + 1);
  return [...seen].filter(([, count]) => count > 1).map(([paragraph]) => paragraph);
}

/** What only this scenario says. */
export function ownOf(scene: WorldScene, shared: string[]): string[] { return paragraphsOf(scene).filter(paragraph => !shared.includes(paragraph)); }

/** The markers under the scenario's name, one line for each thing. "" when none are known. */
export function markerText(scene: WorldScene): string { return scene.markers?.length ? `Markers of ${scene.name}:\n${markerLines(scene.markers)}` : ''; }

/** Everything the briefs say, once, and each scenario's markers, as plain text: for copying and for other screens. Without markers
 *  it is for finding names, and for a model, which gets the markers after the briefs. */
export function textOf(world: World, withMarkers = true): string {
  const shared = sharedOf(world);
  const scenes = world.scenes.map(scene => [
    scene.name, scene.goal && `Goal: ${scene.goal}`, scene.summary, scene.objective,
    ...(world.scenes.length > 1 ? ownOf(scene, shared) : []), withMarkers ? markerText(scene) : '',
  ].filter(Boolean).join('\n'));
  return [`${world.challenge}, ${titleOf(world)}`, ...(shared.length ? [shared.join('\n')] : []), ...scenes].join('\n\n');
}

// ── the list ──

/** The worlds of a challenge: its scenarios by wave and world code, and black box ones apart from the rest. */
export function worldsIn(challenge: Challenge): World[] {
  const worlds: World[] = [];
  for (const { id, name, goal, summary, objective, background, markers, wave, blackBox } of challenge.scenarios) {
    const scene: WorldScene = { id, name, goal, summary, objective, background, markers };
    const world = makeWorld({ challenge: challenge.name, slug: challenge.slug, wave: wave ?? undefined, blackBox, scenes: [scene] });
    const there = worlds.find(one => one.id === world.id);
    if (there) there.scenes.push(scene); else worlds.push(world);
  }
  return worlds;
}

/** Takes apart worlds that were saved as one although their scenarios have different codes. Each part gets the notes, because nobody
 *  can tell which part they are about. A summary of the mixture is dropped: it would be wrong for all. Two worlds that end up with
 *  one id are joined. Doing this again changes nothing. */
export function splitWorlds(saved: World[]): World[] {
  const worlds = new Map<string, World>();
  for (const world of saved) {
    const codes = [...new Set(world.scenes.map(codeOfScene))];
    // A world without scenarios has no codes, and stays as it is.
    const parts = !codes.length ? [world] : codes.map(code => ({
      ...makeWorld({ ...world, scenes: world.scenes.filter(scene => codeOfScene(scene) === code) }), notes: world.notes,
      ...(codes.length === 1 ? { summary: world.summary, summaryBy: world.summaryBy } : {}),
    }));
    for (const part of parts) {
      const there = worlds.get(part.id);
      worlds.set(part.id, there ? joined(there, part) : part);
    }
  }
  return [...worlds.values()];
}

/** The same world twice. The first one is the newer reading, so the other only fills what it lacks. Different notes are both kept,
 *  one under the other. */
function joined(world: World, other: World): World {
  const scenes = world.scenes.map(scene => {
    const twin = other.scenes.find(one => one.id === scene.id);
    if (!twin) return scene;
    const filled = { ...scene, markers: scene.markers?.length ? scene.markers : twin.markers ?? [] };
    for (const name of TEXTS) filled[name] ||= twin[name];
    return filled;
  });
  return {
    ...world, scenes: [...scenes, ...other.scenes.filter(scene => !world.scenes.some(one => one.id === scene.id))],
    notes: world.notes === other.notes ? world.notes : [world.notes, other.notes].filter(Boolean).join('\n\n'),
    ...(world.summary ? {} : { summary: other.summary, summaryBy: other.summaryBy }),
  };
}

/** In the order of the list: by wave, then black box last, then code, with "WB2" before "WB10". */
export function sortedWorlds(worlds: World[]): World[] {
  return [...worlds].sort((one, other) => (one.wave ?? 0) - (other.wave ?? 0) || Number(one.blackBox) - Number(other.blackBox) || compareNumeric(codeOf(one), codeOf(other)));
}

/** The world picked last time. An id from before world codes gives the first of the worlds that one was split into. */
export function pickedWorld(id: string, worlds: World[]): World | null {
  return worlds.find(world => world.id === id) ?? sortedWorlds(worlds.filter(world => world.id.startsWith(`${id}|`)))[0] ?? worlds[0] ?? null;
}

/** What was just read, joined with what was kept. Notes and summary stay, and so does a scenario the Arena no longer lists. Markers
 *  are replaced too, but never by none. New worlds come first. */
export function mergeWorlds(fresh: World[], kept: World[]): World[] {
  const known = new Map(kept.map(world => [world.id, world]));
  const added: World[] = [];
  for (const world of fresh) {
    const old = known.get(world.id);
    if (!old) { added.push(world); continue; }
    const read = world.scenes.map(scene => (scene.markers?.length ? scene : { ...scene, markers: old.scenes.find(one => one.id === scene.id)?.markers ?? [] }));
    const gone = old.scenes.filter(scene => !world.scenes.some(one => one.id === scene.id));
    known.set(world.id, { ...old, challenge: world.challenge, scenes: [...read, ...gone] });
  }
  return [...added, ...known.values()];
}

// ── the file ──

const isText = (value: unknown): value is string => typeof value === 'string';
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether a saved document has the shape of a dossier. Markers may be missing in an older file. */
export function isDossier(value: unknown): value is World[] {
  return Array.isArray(value) && value.every(world => isRecord(world)
    && [world['id'], world['challenge'], world['slug'], world['summary'], world['summaryBy'], world['notes']].every(isText)
    && typeof world['blackBox'] === 'boolean' && ['number', 'undefined'].includes(typeof world['wave'])
    && Array.isArray(world['scenes']) && world['scenes'].every(isScene));
}

function isScene(value: unknown): value is WorldScene {
  return isRecord(value) && [value['id'], value['name'], ...TEXTS.map(name => value[name])].every(isText)
    && (value['markers'] === undefined || Array.isArray(value['markers']) && value['markers'].every(isText));
}
