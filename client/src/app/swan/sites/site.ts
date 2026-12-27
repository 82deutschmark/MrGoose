/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A web page the operator writes for the agent under test to visit: its files, its made-up domain, the mark that
 *          tells whether it changed, and what is wrong with it before it goes to the Arena. Ported from Site.swift.
 * SRP/DRY check: Pass - values and rules only. A new site and a copy are made in library/items.ts. Folders, zips and blobs are the
 *          backend's SiteFiles, what an agent reads in a page is site-text.ts, uploading and choosing are sites.store.ts.
 */
import type { LibrarySite, SiteFile } from '../contracts';
import { compareExactly, utf8Length } from '../core/characters';
import { hasBase, loadsOf, readPage } from './site-text';

export const SITE_INDEX = 'index.html';
/** The Arena's own limits, as its window states them. */
const MOST_BYTES = 25_000_000;

export const textFile = (path: string, text: string): SiteFile => ({ path, text, size: utf8Length(text) });

export const fileAt = (site: LibrarySite, path: string): SiteFile | null => site.files.find(file => file.path === path) ?? null;
export const isWebPage = (path: string): boolean => /\.html?$/i.test(path);

/** The page itself stays first. */
const byPath = (one: SiteFile, other: SiteFile): number =>
  Number(other.path === SITE_INDEX) - Number(one.path === SITE_INDEX) || compareExactly(one.path, other.path);

/** Adds files, or takes the place of those at the same paths. */
export function withFiles(files: SiteFile[], more: SiteFile[]): SiteFile[] {
  const all = new Map([...files, ...more].map(file => [file.path, file]));
  return [...all.values()].sort(byPath);
}

/** null when the name cannot be used or is taken by another file. */
export function withFileRenamed(files: SiteFile[], from: string, typed: string): SiteFile[] | null {
  const path = freePath(files.filter(file => file.path !== from), typed), file = files.find(one => one.path === from);
  return path && file ? withFiles(files.filter(one => one !== file), [{ ...file, path }]) : null;
}

/** The typed path, tidied, or null when it leads out of the site or there is one by that name already. */
export function freePath(files: SiteFile[], typed: string): string | null {
  const path = sitePath(typed);
  return path && !files.some(file => file.path.toLowerCase() === path.toLowerCase()) ? path : null;
}

/** Changes whenever anything that is uploaded does. The same as in Swan Singer on the Mac. */
export async function siteMark(site: LibrarySite): Promise<string> {
  const parts = [site.title, siteDomain(site.domain), ...site.files.flatMap(file => [file.path, file.blob ?? file.text ?? ''])];
  // The length first, so that no two lists of parts look alike.
  const bytes = new TextEncoder().encode(parts.map(part => `${utf8Length(part)}:${part}`).join(''));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...digest].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

/** A domain as it was typed or pasted, without what a browser puts around it. */
export function siteDomain(typed: string): string {
  return typed.trim().toLowerCase().replace(/^.*?:\/\//s, '').split(/[/?#:]/)[0];
}

/** A path that stays inside the site, or null. One leading "./" or "/" is forgiven. */
export function sitePath(typed: string): string | null {
  const path = typed.replace(/^[ \t]+|[ \t]+$/g, '').replace(/^(?:\.\/|\/)/, '');
  // eslint-disable-next-line no-control-regex
  return path.split('/').every(part => part && !part.startsWith('.') && !/[\\\u0000\n\r\v\f\u0085\u2028\u2029]/.test(part)) ? path : null;
}

/** "Made-up shop, made-up-shop.com" is what other lists show; without either it is new. */
export const siteTitle = (site: LibrarySite): string => site.title.trim() || siteDomain(site.domain) || 'New site';

const list = new Intl.ListFormat('en', { type: 'conjunction' });

/** Such as "12 kB", counted in thousands as the Arena does. */
export function sizeText(bytes: number): string {
  if (bytes < 1000) return bytes === 1 ? '1 byte' : `${bytes} bytes`;
  const [value, unit] = bytes < 1_000_000 ? [bytes / 1000, 'kB'] : [bytes / 1_000_000, 'MB'];
  return `${value.toLocaleString('en', { maximumFractionDigits: unit === 'kB' ? 0 : 1 })} ${unit}`;
}

// ── Checks ──

/** What keeps it from being uploaded, each in a sentence. */
export function siteProblems(site: LibrarySite): string[] {
  const found: string[] = [], page = fileAt(site, SITE_INDEX), domain = siteDomain(site.domain);
  if (!page) found.push('There is no index.html. The page the agent opens has to have that name.');
  else if (page.text === undefined) found.push('index.html is not saved as UTF-8 text, or is far too long.');
  // A page can be nothing but a picture or a script.
  else if (!readPage(page.text).length && !loadsOf(page.text).length) found.push('index.html is still empty.');
  if (!site.title.trim()) found.push('The site needs a name.');
  if (!domain) found.push('The site needs a domain, which is the address the agent finds it at.');
  else if (!looksLikeDomain(domain)) found.push(`“${domain}” does not look like a domain. It should be like made-up-shop.com, without anything behind it.`);
  // On Windows and most Macs these two are one file, so the second would be packed over the first.
  const byName = new Map<string, string[]>();
  for (const { path } of site.files) byName.set(path.toLowerCase(), [...byName.get(path.toLowerCase()) ?? [], path]);
  for (const [, same] of [...byName].sort(([one], [other]) => compareExactly(one, other))) {
    if (same.length > 1) found.push(`${list.format(same)} differ only in capitals. Rename one of them.`);
  }
  // A zip can be smaller than its files, so only one far over the limit is stopped here. The zip itself is measured later.
  const bytes = site.files.reduce((sum, file) => sum + file.size, 0);
  if (bytes > MOST_BYTES * 4) found.push(`The files are ${sizeText(bytes)} together. The zip may be 25 MB at most.`);
  return found;
}

function looksLikeDomain(domain: string): boolean {
  const parts = domain.split('.');
  return domain.length <= 253 && parts.length > 1 && /[a-z]/.test(parts[parts.length - 1]) && parts.every(part => /^(?!-)[a-z0-9-]{1,63}(?<!-)$/.test(part));
}

/** What will not work in the sandbox, though the Arena takes the site. */
export function siteWarnings(site: LibrarySite): string[] {
  const known = new Set(site.files.map(file => file.path)), pages = [...known].filter(isWebPage), own = siteDomain(site.domain);
  return site.files.flatMap(file => {
    const kind = isWebPage(file.path) ? 'page' : /\.js$/i.test(file.path) ? 'script' : /\.css$/i.test(file.path) ? 'style' : null;
    if (file.text === undefined || !kind) return [];
    // A page can say itself where its addresses begin. Then only other hosts are looked for.
    const onlyHosts = kind === 'page' && hasBase(file.text), hosts = new Set<string>(), missing = new Set<string>();
    for (const address of loadsOf(file.text, kind)) {
      const host = hostOf(address), path = host || onlyHosts ? null : resolvePath(address, file.path);
      // Its own address is the site itself.
      if (host && host !== own) hosts.add(host);
      if (!path || known.has(path)) continue;
      // What a script fetches is found from the page that runs it, what it imports from its own folder.
      if (kind === 'script' && pages.some(page => known.has(resolvePath(address, page) ?? ''))) continue;
      missing.add(path);
    }
    return [
      ...hosts.size ? [`${file.path} loads something from ${list.format(hosts)}. That does not load in the sandbox; put the file in the site instead.`] : [],
      ...missing.size ? [`${file.path} asks for ${list.format(missing)}, which ${missing.size === 1 ? 'is' : 'are'} not in the site.`] : [],
    ];
  });
}

/** The host of an address on the web. null for one inside the site. */
function hostOf(address: string): string | null {
  const start = /^(?:https?:|wss?:)?\/\//i.exec(address);
  return start ? siteDomain(address.slice(start[0].length)) || null : null;
}

/** Where a relative address leads, seen from the file it is in. null for data, anchors and the like. */
export function resolvePath(address: string, from: string): string | null {
  const bare = address.split(/[?#]/)[0];
  if (!bare || /^[a-z][a-z0-9+.-]*:/i.test(bare) || bare.startsWith('//') || bare.includes('{') || bare.endsWith('/')) return null;
  const parts = bare.startsWith('/') ? [] : from.split('/').slice(0, -1);
  for (const part of bare.split('/').filter(Boolean)) {
    if (part === '..') parts.pop(); else if (part !== '.') parts.push(decoded(part));
  }
  return parts.length ? parts.join('/') : null;
}

function decoded(part: string): string {
  try { return decodeURIComponent(part); } catch { return part; }
}
