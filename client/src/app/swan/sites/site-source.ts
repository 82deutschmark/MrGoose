/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Cuts the source of a web page into its pieces: words, comments, elements with their attributes, and the inside of
 *          scripts and styles. A small reader of its own, so nothing in the page runs and nothing is fetched. Ported from the
 *          second half of SiteText.swift.
 * SRP/DRY check: Pass - reading only; what an agent makes of the pieces is site-text.ts, drawing the page is site-drawing.ts.
 */

export interface PageAttribute { name: string; value: string; }
export type PagePiece =
  | { kind: 'text'; text: string } | { kind: 'comment'; text: string }
  | { kind: 'open'; name: string; attributes: PageAttribute[]; isClosed: boolean }
  | { kind: 'close'; name: string }
  /** The inside of a script or a style, which is not HTML. */
  | { kind: 'raw'; name: string; text: string };

const LETTER = /[a-z]/i;
const SPACE = /[ \t\n\f\r]/;

export function piecesOf(html: string): PagePiece[] {
  const found: PagePiece[] = [], lower = asciiLower(html);
  /** Where these signs begin, whatever their capitals. The end when they never come. */
  const find = (signs: string, from: number): number => {
    const at = lower.indexOf(signs, from);
    return at < 0 ? html.length : at;
  };
  let at = 0;
  while (at < html.length) {
    if (html[at] !== '<') {
      const end = find('<', at);
      found.push({ kind: 'text', text: html.slice(at, end) });
      at = end;
      continue;
    }
    if (html.startsWith('<!--', at)) {
      // One that never ends takes in the rest of the page, as in a browser.
      const end = find('-->', at + 4);
      found.push({ kind: 'comment', text: html.slice(at + 4, end) });
      at = Math.min(end + 3, html.length);
      continue;
    }
    const isEnd = html[at + 1] === '/', start = at + (isEnd ? 2 : 1);
    if (!LETTER.test(html[start] ?? '')) {
      if (html[start] === '!' || html[start] === '?') at = Math.min(find('>', start) + 1, html.length);
      else {
        // One that begins nothing is just that.
        found.push({ kind: 'text', text: '<' });
        at++;
      }
      continue;
    }
    const element = elementAt(html, start);
    at = element.end;
    if (isEnd) { found.push({ kind: 'close', name: element.name }); continue; }
    found.push({ kind: 'open', name: element.name, attributes: element.attributes, isClosed: element.isClosed });
    if (['script', 'style', 'textarea'].includes(element.name)) {
      const end = find(`</${element.name}`, at), text = html.slice(at, end);
      found.push(element.name === 'textarea' ? { kind: 'text', text } : { kind: 'raw', name: element.name, text });
      at = end;
    }
  }
  return found;
}

/** Only the letters A to Z, so that every place stays where it was. */
function asciiLower(text: string): string { return text.replace(/[A-Z]+/g, letters => letters.toLowerCase()); }

/** `start` is the first letter of its name, `end` is right behind the ">". */
function elementAt(html: string, start: number): { name: string; attributes: PageAttribute[]; isClosed: boolean; end: number } {
  /** From here to the first sign that fits, or the end. */
  const until = (from: number, stop: (sign: string) => boolean): number => {
    let place = from;
    while (place < html.length && !stop(html[place])) place++;
    return place;
  };
  const isSpace = (sign: string) => SPACE.test(sign);
  let at = until(start, sign => isSpace(sign) || sign === '>' || sign === '/');
  const name = asciiLower(html.slice(start, at)), attributes: PageAttribute[] = [];
  let isClosed = false;
  while (at < html.length) {
    if (isSpace(html[at])) { at++; continue; }
    if (html[at] === '>') { at++; break; }
    if (html[at] === '/') { isClosed = html[at + 1] === '>'; at++; continue; }
    const key = at;
    // Also a "=" that comes first, which is then part of the name.
    at = until(at + 1, sign => isSpace(sign) || sign === '=' || sign === '>' || sign === '/');
    const named = asciiLower(html.slice(key, at));
    at = until(at, sign => !isSpace(sign));
    let value = '';
    if (html[at] === '=') {
      at = until(at + 1, sign => !isSpace(sign));
      const quote = html[at];
      if (quote === '"' || quote === "'") {
        const end = until(at + 1, sign => sign === quote);
        value = html.slice(at + 1, end);
        at = Math.min(end + 1, html.length);
      } else {
        const end = until(at, sign => isSpace(sign) || sign === '>');
        value = html.slice(at, end);
        at = end;
      }
    }
    attributes.push({ name: named, value: withoutCodes(value) });
  }
  return { name, attributes, isClosed, end: at };
}

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00A0', mdash: '—', ndash: '–', hellip: '…', copy: '©', reg: '®', trade: '™', bull: '•', middot: '·',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', euro: '€', pound: '£', times: '×', rarr: '→', larr: '←',
  shy: '\u00AD', zwnj: '\u200C', zwj: '\u200D',
};

/** Codes such as &amp; and &#8217; as the signs they stand for. One that is not known stays as it is written. */
export function withoutCodes(text: string): string {
  return text.replace(/&(?:#([0-9]{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z]+));/g, (whole, decimal?: string, hex?: string, name?: string) => {
    if (name) return Object.hasOwn(NAMED, name) ? NAMED[name] : whole;
    const number = decimal ? parseInt(decimal, 10) : parseInt(hex ?? '', 16);
    return number > 0x10FFFF || (number >= 0xD800 && number <= 0xDFFF) ? whole : String.fromCodePoint(number);
  });
}
