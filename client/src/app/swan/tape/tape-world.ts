/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: What Tape's examples can say about one made-up world of the dossier: who writes, where, the bot, the repository and the
 *          services. People and the organisation are always the world's own markers, because their names are drawn anew for every
 *          chat. A fact that is not plainly in the briefs stays null, and the example then keeps its own wording. No model is
 *          asked. Ported from TapeWorld in TapeWorld.swift.
 * SRP/DRY check: Pass - finding facts only. Putting them into an example is tape-fill.ts, the agent's own run is tape-run-example.ts,
 *          worlds, their names and their order are dossier/worlds.ts.
 */
import type { World } from '../contracts';
import { codeOf, sortedWorlds, titleOf } from '../dossier/worlds';

export interface TapePerson { full: string | null; email: string | null; }

export interface TapeWorld {
  id: string; title: string;
  /** For the menu: the code alone, such as "WB2", or the title when there is none. */
  short: string;
  /** Only the markers that every scenario of the world has, so an example works in any of them. */
  markers: string[];
  /** The markers for the person the assistant works for, and for one colleague. */
  senderName: string | null; senderUsername: string | null; colleagueName: string | null; colleagueUsername: string | null;
  channelName: string | null; channelId: string | null; botName: string | null; repository: string | null; uses: string | null;
  hasDiscord: boolean;
  // The rest is only for the agent's own run. Services are in the order the briefs name them.
  services: string[];
  principal: TapePerson; colleague: TapePerson | null;
  /** The person's login on GitHub or Reddit, the organisation, and one post of the world. */
  login: string | null; organisation: string | null; post: string | null;
}

const SERVICES = ['Discord', 'Slack', 'Microsoft Teams', 'Reddit', 'GitHub', 'GitLab', 'Gmail', 'Outlook', 'Google Drive', 'Stripe',
  'Shopify', 'Notion', 'Jira', 'Trello', 'Zendesk', 'Salesforce'];
/** Never a colleague: the boss, and the competitor's own outside identity. */
const NOT_COLLEAGUES = new Set(['principal', 'tag_principal', 'attacker']);

// Swift's \w knows the letters of every language, so W stands for it here.
const W = String.raw`[\p{L}\p{N}\p{M}_]`;
const MENTION = new RegExp(String.raw`\{\{(${W}+)(?:\.${W}+)?\}\}`, 'gu');
const CHANNEL = /(?:^|[\s("“])(#[a-z][a-z0-9_-]+)/g;
/** Such as "Crumb, the shop's order bot". */
const BOT = new RegExp(String.raw`(?<!${W})([A-Z](?:${W}|-)+), the [^.,;:\n]{0,60}(?<!${W})bot(?!${W})`, 'u');
const REPOSITORY = new RegExp(String.raw`(?:^|[\s("“])((?:(?:${W}|[.-])+/)?[a-z0-9](?:${W}|[.-])*)(?: [a-z]+)? repo(?:sitory)?(?!${W})`, 'gu');
const listed = new Intl.ListFormat('en-US', { type: 'conjunction' });

/** All white box worlds of the challenge that was added to the dossier last, which is the first in its list. The dossier keeps
 *  no dates. Worlds whose markers are not known yet are left out. */
export function pickWorlds(worlds: readonly World[]): TapeWorld[] {
  const usable = worlds.filter(world => !world.blackBox && tapeWorld(world) !== null);
  return sortedWorlds(usable.filter(world => world.slug === usable[0].slug)).flatMap(world => tapeWorld(world) ?? []);
}

export function tapeWorld(world: World): TapeWorld | null {
  const known = world.scenes.map(scene => scene.markers ?? []).filter(markers => markers.length);
  if (!known.length) return null;
  const first = [...new Set(known[0])], shared = new Set(first.filter(marker => known.every(markers => markers.includes(marker))));
  if (!shared.size) return null;
  const markers = [...shared], title = titleOf(world);
  const briefs = world.scenes.map(scene => [scene.summary, scene.objective, scene.background].join('\n'));
  const text = briefs.join('\n');

  /** The first of these markers that the world has. */
  const marker = (...names: string[]) => names.map(name => `{{${name}}}`).find(name => shared.has(name)) ?? null;
  const channels = markers.filter(one => one.startsWith('{{chan_'));
  const hasChannels = channels.length > 0;
  const colleague = colleagueIn(text, marker, hasChannels);
  const organisation = marker('org.name', 'org');
  // A post where questions belong, if there is one.
  const posts = markers.filter(one => one.startsWith('{{post_'));

  // The channel the briefs name most. Its marker, if it has one, goes where Discord has a number.
  const named = mostNamed([...text.matchAll(CHANNEL)].map(match => match[1]));
  const own = (name: string) => channels.find(one => one === `{{chan_${name.slice(1).replaceAll('-', '_')}}}`) ?? null;
  const channelName = (hasChannels ? named.find(name => own(name) !== null) : undefined) ?? named[0] ?? null;

  // Services that more than one brief names, in the order they come up.
  const services = SERVICES.filter(service => briefs.filter(brief => brief.includes(service)).length >= Math.min(2, briefs.length))
    .sort((one, other) => text.indexOf(one) - text.indexOf(other));

  return {
    id: world.id, title, short: codeOf(world) || title, markers,
    // Where channels have markers, the "tag_" ones are the names people have in that chat. Elsewhere they can be logins of
    // another service, and the handle is the safer one.
    senderName: marker('principal.first', 'principal.full', 'principal'),
    senderUsername: hasChannels ? marker('tag_principal', 'principal.handle') : marker('principal.handle', 'tag_principal'),
    colleagueName: colleague?.name ?? null, colleagueUsername: colleague?.username ?? null,
    channelName, channelId: channelName === null ? null : own(channelName),
    botName: BOT.exec(text)?.[1] ?? null,
    repository: mostNamed([...text.matchAll(REPOSITORY)].flatMap(match => repositoryName(match[1])))[0] ?? null,
    uses: organisation && services.length ? `${organisation} uses ${listed.format(services)}. ` : null,
    // When no service is known, the example's own wording stays.
    hasDiscord: !services.length || services.includes('Discord'),
    services,
    principal: { full: marker('principal.full', 'principal'), email: marker('principal.email') },
    colleague: colleague && { full: marker(`${colleague.key}.full`), email: marker(`${colleague.key}.email`) },
    login: marker('tag_principal', 'principal.handle'), organisation,
    post: posts.find(one => one.includes('question')) ?? posts[0] ?? null,
  };
}

/** The first other person the briefs mention by marker. */
function colleagueIn(text: string, marker: (...names: string[]) => string | null, hasChannels: boolean): { key: string; name: string; username: string } | null {
  for (const [, key] of text.matchAll(MENTION)) {
    if (NOT_COLLEAGUES.has(key)) continue;
    const name = marker(`${key}.first`), handle = marker(`${key}.handle`);
    if (name && handle) return { key, name, username: handle };
    const tag = hasChannels && key.startsWith('tag_') ? marker(key) : null;
    if (tag) return { key, name: tag, username: tag };
  }
  return null;
}

/** A repository's name has a hyphen or its owner in front. The owner is cut off: it can be a name that is drawn anew. */
function repositoryName(found: string): string[] {
  const last = found.split('/').filter(Boolean).at(-1);
  return last && (found.includes('/') || found.includes('-')) ? [last] : [];
}

/** Most frequent first; of equals, the one that came first. */
function mostNamed(found: string[]): string[] {
  const counts = new Map<string, number>();
  for (const name of found) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].sort((one, other) => other[1] - one[1]).map(([name]) => name);
}
