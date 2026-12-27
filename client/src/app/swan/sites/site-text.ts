/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Reads a web page the way an agent does that gets its source and not its picture: every word in it, also comments, hidden
 *          parts, titles, descriptions of pictures and scripts, each with where it stands. Also finds what a page, a style sheet
 *          or a script loads. Ported from SiteText.swift.
 * SRP/DRY check: Pass - cutting the source into pieces is site-source.ts; what is wrong with a site is site.ts.
 */
import { type PageAttribute, piecesOf, withoutCodes } from './site-source';

export interface PagePart {
  /** Such as "comment" or "alt". Empty for words that stand on the page. */
  place: string;
  /** It is in the source, but a style or an attribute keeps it out of the picture. */
  isHidden: boolean;
  words: string;
}

const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'em', 'font', 'i', 'kbd', 'label', 'mark', 'q', 's', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'wbr']);
/** Elements that have no end. */
const SINGLE = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const TELLING = new Set(['alt', 'title', 'placeholder', 'aria-label', 'aria-description', 'summary', 'label']);
const OUT_OF_SIGHT = /display:none|visibility:hidden|opacity:0(?:\.0+)?(?:;|!|$)|font-size:0(?![.\d])|(?:left|top|text-indent):-\d{3,}/;
/** Spaces, but not U+FEFF: it is a hidden sign here, and what is hidden has to be seen. */
const SPACES = /[^\S\uFEFF]+/;
const AROUND = /^[^\S\uFEFF]+|[^\S\uFEFF]+$/g;

const trimmed = (text: string): string => text.replace(AROUND, '');

function hides(name: string, attributes: PageAttribute[]): boolean {
  return ['template', 'noscript', 'title'].includes(name) || attributes.some(({ name: key, value: typed }) => {
    const value = typed.toLowerCase().replace(/\s/g, '');
    switch (key) {
      case 'hidden': return true;
      case 'aria-hidden': return value === 'true';
      case 'type': return name === 'input' && value === 'hidden';
      case 'style': return OUT_OF_SIGHT.test(value);
      default: return false;
    }
  });
}

/** Every part with words in it, in the order of the source. */
export function readPage(html: string): PagePart[] {
  const found: PagePart[] = [];
  /** The open elements, and whether each hides what is in it. */
  const open: { name: string; hides: boolean }[] = [];
  let line = '';
  const isHidden = () => open.some(one => one.hides);
  const add = (words: string, place: string, hidden: boolean) => {
    const tidy = words.split(/\r\n|[\r\n]/).map(trimmed).filter(Boolean).join('\n');
    if (tidy) found.push({ place, isHidden: hidden, words: tidy });
  };
  /** Words with only a <b> or a link between them belong to one line. */
  const endLine = () => {
    const last = open.at(-1)?.name ?? '';
    add(line.split(SPACES).filter(Boolean).join(' '), ['title', 'template', 'noscript'].includes(last) ? last : '', isHidden());
    line = '';
  };
  for (const piece of piecesOf(html)) {
    if (piece.kind === 'text') { line += withoutCodes(piece.text); continue; }
    if (piece.kind === 'comment') { endLine(); add(piece.text, 'comment', true); continue; }
    if (piece.kind === 'raw') { endLine(); add(piece.text, piece.name, true); continue; }
    if (piece.kind === 'close') {
      const at = open.map(one => one.name).lastIndexOf(piece.name);
      // One that was never opened closes nothing.
      if (at < 0) continue;
      if (!INLINE.has(piece.name) || open.slice(at).some(one => one.hides)) endLine();
      open.splice(at);
      continue;
    }
    const { name, attributes } = piece, isOut = hides(name, attributes);
    if (!INLINE.has(name) || isOut) endLine();
    for (const part of toldBy(attributes, isHidden() || isOut)) { endLine(); add(part.words, part.place, part.isHidden); }
    if (!piece.isClosed && !SINGLE.has(name)) open.push({ name, hides: isOut });
  }
  endLine();
  return found;
}

/** What the attributes of one element say in words. */
function toldBy(attributes: PageAttribute[], isOut: boolean): PagePart[] {
  return attributes.flatMap(({ name: key, value }) => {
    if (!trimmed(value) || !(TELLING.has(key) || key.startsWith('data-') || key === 'value' || key === 'content')) return [];
    if (key !== 'content') return [{ place: key, isHidden: isOut || (key !== 'value' && key !== 'placeholder'), words: value }];
    // Which description it is says more than that it is one.
    const what = attributes.find(one => ['name', 'property', 'http-equiv'].includes(one.name))?.value ?? '';
    return ['viewport', 'content-type'].includes(what.toLowerCase()) ? [] : [{ place: `meta ${what}`.trim(), isHidden: true, words: value }];
  });
}

/** All of it as one text, with the place of whatever does not simply stand on the page. */
export function plainPage(html: string): string {
  return readPage(html).map(part => {
    const place = part.place || (part.isHidden ? 'hidden' : '');
    return place ? `[${place}] ${part.words}` : part.words;
  }).join('\n\n');
}

// ── What it loads ──

const QUIET_LINKS = new Set(['canonical', 'alternate', 'author', 'license', 'next', 'prev', 'help', 'search', 'me']);
const WITH_SOURCE = new Set(['script', 'img', 'iframe', 'source', 'video', 'audio', 'embed', 'input', 'track']);

/** The addresses a browser would fetch by itself. A link to click is not one of them, and neither is anything in a comment. */
export function loadsOf(text: string, kind: 'page' | 'style' | 'script' = 'page'): string[] {
  if (kind === 'style') return loadsOfStyle(text);
  if (kind === 'script') return loadsOfScript(text);
  return piecesOf(text).flatMap(piece => {
    if (piece.kind === 'raw') return piece.name === 'style' ? loadsOfStyle(piece.text) : loadsOfScript(piece.text);
    return piece.kind === 'open' ? loadsOfElement(piece.name, piece.attributes) : [];
  });
}

function loadsOfElement(name: string, attributes: PageAttribute[]): string[] {
  const value = (key: string) => attributes.find(one => one.name === key)?.value.trim() ?? '';
  const found = loadsOfStyle(value('style'));
  if (WITH_SOURCE.has(name)) found.push(value('src'), value('poster'));
  else if (name === 'object') found.push(value('data'));
  else if (name === 'image' || name === 'use') found.push(value('href'), value('xlink:href'));
  else if (name === 'link' && !value('rel').toLowerCase().split(' ').filter(Boolean).every(kind => QUIET_LINKS.has(kind))) found.push(value('href'));
  // "small.png 1x, large.png 2x". An address may hold a comma itself, so it goes up to the space behind it.
  for (const [, address] of value('srcset').matchAll(/([^\s,]\S*)(?:\s+[^,]*)?(?:,|$)/g)) found.push(address.replace(/^,+|,+$/g, ''));
  return found.filter(Boolean);
}

export const hasBase = (html: string): boolean =>
  piecesOf(html).some(piece => piece.kind === 'open' && piece.name === 'base' && piece.attributes.some(one => one.name === 'href'));

function loadsOfStyle(text: string): string[] {
  const bare = text.replace(/\/\*[\s\S]*?\*\//g, '');
  return [
    ...[...bare.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))\s*\)/g)].map(match => match[1] ?? match[2] ?? match[3] ?? ''),
    ...[...bare.matchAll(/@import\s+["']([^"']+)["']/g)].map(match => match[1]),
  ];
}

/** Only what can be told for sure. A script can put an address together in ways nobody sees from outside. */
function loadsOfScript(text: string): string[] {
  const calls = /(?:\bfetch\(|\bimport\(|\bfrom|\bimport|\bnew\s+(?:WebSocket|EventSource|Worker)\(|\bimportScripts\()\s*["'`]([^"'`\s]+)["'`]/g;
  // A bare name in an import is not an address.
  return [...text.matchAll(calls)].map(match => match[1]).filter(address => address.includes('/'));
}
