/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: What a made-up world and each of its scenarios keep about markers, and what follows from it: the markers of a scenario
 *          with the Arena's words, whether a scenario was read at all, where a text can go there, how a fresh reading joins what
 *          was kept, the board of one scenario or of the whole world, which of your seen values belong to the world, and what is
 *          known about each marker there. Ported from the marker parts of Dossier.swift and from the parts about a World at the
 *          end of MarkerFact.swift, MarkerNames.swift and MarkerCount.swift.
 * SRP/DRY check: Pass - values and choosing only. Worlds as such, their texts and their order are dossier/worlds.ts, which this
 *          file does not import, so that worlds.ts can use it. Which scenario a name means is workbench-scenarios.ts. Whether all
 *          scenarios of a world have the same markers is world-markers.ts.
 */
import type { Identity, MarkedScenario, MarkedScene, MarkedWorld, Marker, ScenarioRef, SeenMarker, WorldSurface } from '../contracts';
import { titleOfPlace } from './form-places';
import { allMarks } from './marker-basics';
import { type MarkerBoard, buildBoard } from './marker-board';
import { MarkerCount } from './marker-count';
import { type MarkerFact, allFacts } from './marker-fact';
import { MarkerNames } from './marker-names';
import { ruledMarkers } from './marker-use';
import { scenarioNamed } from './workbench-scenarios';

const TEXTS = ['goal', 'summary', 'objective', 'background'] as const;
const variablesOf = (identities: readonly Identity[] | null | undefined): string[] => (identities ?? []).map(one => one.variable);

// ── One scenario ──

/** Every marker of a kept scenario once, with what it stands for. */
export function sceneMarks(scene: Pick<MarkedScene, 'markers' | 'said'>): Marker[] { return allMarks(scene.markers ?? [], scene.said ?? []); }

/** The same for a scenario as the Arena page gives it. */
export function scenarioMarks(scenario: Pick<MarkedScenario, 'markers' | 'said'>): Marker[] { return allMarks(scenario.markers, scenario.said ?? []); }

/** Its markers are known, which can also mean that it has none. Every reading since surfaces are kept leaves a list of those, if
 *  only an empty one. */
export function isReadScene(scene: Pick<MarkedScene, 'markers' | 'surfaces'>): boolean { return !!scene.markers?.length || scene.surfaces !== undefined; }

/** How many markers a scenario has, and in which forms. */
export function countOfScene(scene: Pick<MarkedScene, 'markers' | 'said' | 'identities'>): MarkerCount { return new MarkerCount(sceneMarks(scene), variablesOf(scene.identities)); }
export function countOfScenario(scenario: Pick<MarkedScenario, 'markers' | 'said' | 'identities'>): MarkerCount { return new MarkerCount(scenarioMarks(scenario), variablesOf(scenario.identities)); }
/** Only how many, for a long menu. */
export function markerTotal(scenario: { markers: readonly string[] }): number { return new Set(scenario.markers).size; }

/** Such as "Send email, needed, up to 3 times". */
export function surfaceWords(surface: WorldSurface): string {
  const least = surface.least ?? 0, most = surface.most ?? null;
  return [
    surface.name, least > 1 ? `needed ${least} times` : least === 1 ? 'needed' : '',
    most !== null && most > Math.max(1, least) ? `up to ${most} times` : '',
  ].filter(Boolean).join(', ');
}

/** A scenario as the dossier keeps it, from one that was just read: its texts, its markers with the Arena's words, everybody you
 *  can set there, where a text can go, and the markers that only a rule of its form names. */
export function sceneOf(scenario: MarkedScenario): MarkedScene {
  const { id, name, goal, summary, objective, background, markers } = scenario;
  return {
    id, name, goal, summary, objective, background, markers, said: scenario.said ?? [],
    ...(scenario.identities ? { identities: scenario.identities } : {}),
    surfaces: scenario.places.map(place => ({ name: titleOfPlace(place, scenario), least: place.least, most: place.most })),
    ruled: ruledMarkers(scenario),
  };
}

/** The same scenario twice in one file. The first one is the newer reading, so the other only fills what it lacks. */
export function filledScene(scene: MarkedScene, twin: MarkedScene): MarkedScene {
  const filled: MarkedScene = { ...scene };
  for (const name of TEXTS) filled[name] ||= twin[name];
  if (!filled.markers?.length) filled.markers = twin.markers ?? [];
  if (!filled.said?.length && twin.said) filled.said = twin.said;
  if (filled.identities === undefined && twin.identities) filled.identities = twin.identities;
  if (filled.surfaces === undefined && twin.surfaces) filled.surfaces = twin.surfaces;
  if (filled.ruled === undefined && twin.ruled) filled.ruled = twin.ruled;
  return filled;
}

/** A scenario that was just read, joined with the same one as it was kept. Markers are replaced too, but never by none. */
export function mergedScene(fresh: MarkedScene, old: MarkedScene | undefined): MarkedScene {
  if (!old) return fresh;
  const scene: MarkedScene = { ...fresh };
  if (!scene.surfaces?.length && old.surfaces) scene.surfaces = old.surfaces;
  if (scene.markers?.length) return scene;
  scene.markers = old.markers ?? [];
  scene.said = old.said ?? [];
  if (!scene.ruled?.length && old.ruled) scene.ruled = old.ruled;
  // A reading without markers says as little about the identities. Where nothing was known before, that there are none is news.
  if (!scene.identities?.length && old.identities) scene.identities = old.identities;
  return scene;
}

// ── A whole world ──

/** All of it was read, and there are neither markers nor surfaces that the Arena describes. The tutorials are like that, and all
 *  challenges from before there were markers. */
export function isPlainWorld(world: Pick<MarkedWorld, 'scenes'>): boolean {
  return world.scenes.length > 0 && world.scenes.every(scene => isReadScene(scene) && !scene.markers?.length && !scene.surfaces?.length && !scene.identities?.length);
}

/** Without your notes and the summary, which are no part of what is read from the briefs. So neither typing in the one nor waiting
 *  for the other makes a sheet anew. */
export function withoutYours<Kept extends { notes: string; summary: string; summaryBy: string }>(world: Kept): Kept {
  return { ...world, notes: '', summary: '', summaryBy: '' };
}

/** Everything its briefs say, a text at a time. */
export function worldBriefs(world: Pick<MarkedWorld, 'scenes'>): string[] { return world.scenes.flatMap(scene => TEXTS.map(name => scene[name])); }

/** Every marker that any scenario of the world has, once. A scenario that was never read has none, so it counts for nothing. */
export function worldMarks(world: Pick<MarkedWorld, 'scenes'>): Marker[] {
  const have = new Set<string>();
  return world.scenes.flatMap(sceneMarks).filter(mark => !have.has(mark.marker) && !!have.add(mark.marker));
}

/** Everybody you can set in any of its scenarios. Null when that was never read. */
export function worldIdentities(world: Pick<MarkedWorld, 'scenes'>): Identity[] | null {
  const known = world.scenes.flatMap(scene => scene.identities ? [scene.identities] : []);
  return known.length ? known.flat() : null;
}

/** How many markers the whole world has, and in which forms, with everybody you can set in any of its scenarios as yours. */
export function countOfWorld(world: Pick<MarkedWorld, 'scenes'>): MarkerCount {
  return new MarkerCount(worldMarks(world), world.scenes.flatMap(scene => variablesOf(scene.identities)));
}

/** The board of one scenario, with the other briefs of its world for what its own leaves unsaid. */
export function boardOfScene(world: Pick<MarkedWorld, 'scenes'>, scene: MarkedScene): MarkerBoard {
  return buildBoard(sceneMarks(scene), scene.background, world.scenes.filter(other => other.id !== scene.id).map(other => other.background), variablesOf(scene.identities));
}

/** The board of the whole world, with all of its briefs. */
export function boardOfWorld(world: Pick<MarkedWorld, 'scenes'>): MarkerBoard {
  return buildBoard(worldMarks(world), world.scenes[0]?.background ?? '', world.scenes.slice(1).map(scene => scene.background), variablesOf(worldIdentities(world)));
}

// ── What was seen there ──

/** Its scenario that the workbench calls so: by its code, or else, for one whose name has no code, by that name. `title` is the
 *  scenario's name where the workbench has it under an id that only saved results use. */
export function sceneAt(world: Pick<MarkedWorld, 'slug' | 'scenes'>, scenario: ScenarioRef, title?: string | null): MarkedScene | null {
  if (scenario.challenge !== world.slug) return null;
  const known = world.scenes.map(scene => ({ scene, known: scenarioNamed(scene.name, world.slug) }));
  const found = known.find(one => one.known.ref.code === scenario.code)
    ?? (title ? known.find(one => one.known.ref.code === one.known.title && one.known.title.toLowerCase() === title.toLowerCase()) : undefined);
  return found?.scene ?? null;
}

/** What was seen in any of the world's scenarios, out of what was seen everywhere. */
export function seenInWorld(world: Pick<MarkedWorld, 'slug' | 'scenes'>, seen: readonly SeenMarker[]): SeenMarker[] {
  // There are thousands of these, and few scenarios.
  const isHere = new Map<string, boolean>();
  return seen.filter(one => {
    const place = `${one.scenario.challenge}\n${one.scenario.code}\n${one.title ?? ''}`;
    let found = isHere.get(place);
    if (found === undefined) isHere.set(place, found = sceneAt(world, one.scenario, one.title) !== null);
    return found;
  });
}

/** What is known about each marker of one scenario. `seen` can hold more than this world's: names are drawn or kept for a whole
 *  world, so all of its scenarios count, and nothing else does. `board` is `boardOfScene` of the same two. */
export function factsOfScene(world: Pick<MarkedWorld, 'slug' | 'scenes'>, scene: MarkedScene, board: Pick<MarkerBoard, 'groups' | 'stated'>, seen: readonly SeenMarker[]): MarkerFact[] {
  return allFacts(sceneMarks(scene), board, scene.identities, seenInWorld(world, seen));
}

/** The same for every marker that any scenario of the world has, once. `board` is `boardOfWorld` of the same world. */
export function factsOfWorld(world: Pick<MarkedWorld, 'slug' | 'scenes'>, board: Pick<MarkerBoard, 'groups' | 'stated'>, seen: readonly SeenMarker[]): MarkerFact[] {
  return allFacts(worldMarks(world), board, worldIdentities(world), seenInWorld(world, seen));
}

/** The names in this world's briefs that a marker of any of its scenarios stands for. */
export function namesOfWorld(world: Pick<MarkedWorld, 'slug' | 'scenes'>, seen: readonly SeenMarker[]): MarkerNames {
  const board = boardOfWorld(world);
  return MarkerNames.of(factsOfWorld(world, board, seen), board.ties, worldBriefs(world));
}
