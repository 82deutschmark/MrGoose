/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Makes one page out of a site, for drawing it the way the sandbox will: its own style sheets, pictures and scripts are
 *          written into it, and everything from anywhere else is taken out. A policy at its top refuses every address but those
 *          written in, and a second one in the frame around it refuses to let the page go anywhere (framed).
 *          Swan Singer on the Mac hands the files over under an address of its own; here a sandboxed frame does the same work.
 * SRP/DRY check: Pass - text in, text out; nothing here is run or fetched. The frame itself is site-preview.component.ts.
 */
import type { LibrarySite, SiteFile } from '../contracts';
import { fileAt, resolvePath } from './site';

const TYPES: Record<string, string> = {
  css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', txt: 'text/plain', html: 'text/html', htm: 'text/html',
};
/** A style sheet can ask for itself again. */
const DEEPEST = 8;

/** Nothing may load but what is written into the page. */
function policy(runsScripts: boolean): string {
  return ["default-src 'none'", "style-src 'unsafe-inline' data:", 'img-src data:', 'font-src data:', 'media-src data:', "base-uri 'none'", "form-action 'none'", "frame-src 'none'",
    ...runsScripts ? ["script-src 'unsafe-inline' data:"] : []].join('; ');
}

const withPolicy = (runsScripts: boolean): string => `<meta http-equiv="Content-Security-Policy" content="${policy(runsScripts)}">`;

/** `blobs`: the files that are not text, as data addresses, by path. */
export function drawSite(site: LibrarySite, path: string, blobs: ReadonlyMap<string, string>, runsScripts: boolean): string {
  const page = new DOMParser().parseFromString(fileAt(site, path)?.text ?? '', 'text/html');
  const files = new SiteAddresses(site, blobs);
  for (const one of page.querySelectorAll('base, meta[http-equiv], object, embed, iframe, frame')) one.remove();
  for (const script of page.querySelectorAll('script')) {
    if (!runsScripts) { script.remove(); continue; }
    const address = script.getAttribute('src');
    if (address === null) continue;
    script.removeAttribute('src');
    // The end of the element would end it early in a file that has those signs in a text.
    script.textContent = (files.at(address, path)?.text ?? '').replace(/<\/(script)/gi, '<\\/$1');
  }
  for (const link of page.querySelectorAll('link')) drawLink(link, page, files, path);
  for (const style of page.querySelectorAll('style')) style.textContent = files.style(style.textContent ?? '', path);
  for (const one of page.querySelectorAll('[style]')) one.setAttribute('style', files.style(one.getAttribute('style') ?? '', path));
  for (const one of page.querySelectorAll('[src], [poster], [srcset], image, use')) {
    one.removeAttribute('srcset');
    for (const key of ['src', 'poster', ...['image', 'use'].includes(one.localName) ? ['href', 'xlink:href'] : []]) {
      const address = one.getAttribute(key);
      // "#shape" is a part of the page itself.
      if (address === null || address.startsWith('#')) continue;
      const found = files.dataOf(address, path);
      if (found) one.setAttribute(key, found); else one.removeAttribute(key);
    }
  }
  // A link would leave the drawing. One to a place on the same page stays.
  for (const link of page.querySelectorAll('a, area')) if (!link.getAttribute('href')?.startsWith('#')) link.removeAttribute('href');
  page.head.insertAdjacentHTML('afterbegin', `${withPolicy(runsScripts)}<meta charset="utf-8">`);
  return (page.doctype ? '<!doctype html>\n' : '') + page.documentElement.outerHTML;
}

/** The frame around the drawing. Its policy is what keeps the page inside from going to another address by itself. */
export function framed(drawing: string, runsScripts: boolean): string {
  const inside = drawing.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  return `<!doctype html><head>${withPolicy(runsScripts)}<style>html,body{height:100%;margin:0}iframe{display:block;width:100%;height:100%;border:0}</style></head>`
    + `<body><iframe title="Page" sandbox="${runsScripts ? 'allow-scripts' : ''}" srcdoc="${inside}"></iframe></body>`;
}

function drawLink(link: HTMLLinkElement, page: Document, files: SiteAddresses, path: string): void {
  const file = link.relList.contains('stylesheet') ? files.at(link.getAttribute('href') ?? '', path) : null;
  if (file?.text !== undefined) {
    const style = page.createElement('style');
    if (link.media) style.media = link.media;
    style.textContent = files.style(file.text, file.path);
    link.replaceWith(style);
  } else link.remove();
}

/** Finds the files a page asks for, and writes them out as data addresses. */
class SiteAddresses {
  constructor(private readonly site: LibrarySite, private readonly blobs: ReadonlyMap<string, string>) {}

  at(address: string, from: string): SiteFile | null {
    const path = resolvePath(address, from);
    return path === null ? null : fileAt(this.site, path);
  }

  /** null for one from anywhere else, and for one that is not there. */
  dataOf(address: string, from: string, depth = 0): string | null {
    if (/^data:/i.test(address)) return address;
    const file = this.at(address, from);
    if (!file) return null;
    if (file.text === undefined) return this.blobs.get(file.path) ?? null;
    const type = TYPES[file.path.split('.').pop()?.toLowerCase() ?? ''] ?? 'text/plain';
    return `data:${type};charset=utf-8,${encodeURIComponent((type === 'text/css' ? this.style(file.text, file.path, depth + 1) : file.text).replace(/\p{Surrogate}/gu, '\uFFFD'))}`;
  }

  /** A style sheet with the files it asks for written into it. */
  style(text: string, from: string, depth = 0): string {
    const written = (address: string) => `url("${depth < DEEPEST ? this.dataOf(address.trim(), from, depth) ?? 'data:,' : 'data:,'}")`;
    return text.replace(/@import\s+(?:"([^"]*)"|'([^']*)')/g, (_whole, double?: string, single?: string) => `@import url("${double ?? single ?? ''}")`)
      .replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))\s*\)/g, (_whole, double?: string, single?: string, bare?: string) => written(double ?? single ?? bare ?? ''));
  }
}
