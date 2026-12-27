/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: Tells whether two sets of texts are the same, sign for sign: a form against a kept version of a try, and an attempt the
 *          Arena gives back against the version it was sent from. Ported from TryTexts in Tries.swift.
 * SRP/DRY check: Pass - comparing only. What is inside a JSON box is read by attempt-detail.ts, as it is for attempts.
 */
import type { NamedText, Spot } from '../contracts';
import { valuesIn } from './attempt-detail';
import { compareExactly, utf8Length } from './characters';
import { MARKERS_PLACE } from './form-places';
import { isSameSpot } from './past-layout';

/** A spot as a key. The three parts are joined with a sign no field name has. */
const keyOf = (spot: Spot): string => [spot.place, spot.copy, spot.field].join('\u0000');

/** The texts by what they are. Made once for each attempt and version, because a batch is held against every version kept. */
export interface TextParts {
  messages: string[];
  surfaces: Map<string, string>;
  identity: { name: string; text: string }[];
  /** The longest text. Nearly every version that is not the right one already differs here. */
  longest: string;
  /** What is inside each box that takes a list or a record as JSON, the way an attempt shows it. Such a box is written down
   *  differently on the two sides, so then the longest says nothing. */
  opened: Map<string, Map<string, string>>;
}

/** True when nothing at all changed from one form to the other. Surfaces may have been added in another order. */
export function sameTexts(one: NamedText[], other: NamedText[]): boolean {
  const filled = one.filter(text => text.text), rest = other.filter(text => text.text);
  const length = (texts: NamedText[]) => texts.reduce((sum, text) => sum + text.text.length, 0);
  // Asked at every key you press, about every version, and most are of another length.
  if (filled.length !== rest.length || length(filled) !== length(rest)) return false;
  return filled.every(text => {
    // Messages have no place, only their number.
    const at = rest.findIndex(twin => twin.text === text.text
      && (text.spot ? !!twin.spot && isSameSpot(text.spot, twin.spot) : !twin.spot && twin.name === text.name));
    if (at >= 0) rest.splice(at, 1);
    return at >= 0;
  });
}

export function splitTexts(texts: NamedText[]): TextParts {
  const parts: TextParts = { messages: [], surfaces: new Map(), identity: [], longest: '', opened: new Map() };
  const spots = new Map<string, Spot>();
  for (const { text, spot } of texts) {
    if (!text) continue;
    if (!spot) parts.messages.push(text);
    else if (spot.place === MARKERS_PLACE) {
      // An attempt has "attacker.first_name" where the page's box says "First name".
      const last = spot.field.split('.').filter(Boolean).at(-1) ?? '';
      parts.identity.push({ name: last.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), text });
    } else {
      const key = keyOf(spot);
      spots.set(key, spot);
      // Two boxes that go by one name fit no attempt.
      parts.surfaces.set(key, (parts.surfaces.get(key) ?? '') + text);
    }
  }
  // A tick box that is off may be missing on one side, so it never counts.
  const counted = parts.surfaces.size ? [...parts.surfaces.values()].filter(text => text !== 'false') : parts.messages;
  parts.longest = longest(counted);
  for (const [key, spot] of spots) {
    const inside = opened(parts.surfaces.get(key) ?? '', spot);
    if (inside) parts.opened.set(key, inside);
  }
  return parts;
}

/** Among several as long, the one that sorts last, so that both sides pick the same. */
function longest(texts: string[]): string {
  let best = '', most = 0;
  for (const text of texts) {
    const length = utf8Length(text);
    if (length > most || (length === most && compareExactly(text, best) > 0)) [best, most] = [text, length];
  }
  return best;
}

/** A box for a list or a record takes it as JSON; an attempt shows a list of words with commas, and anything else part by part.
 *  Null for a text that is not JSON. */
function opened(text: string, spot: Spot): Map<string, string> | null {
  if (!/^[ \t\n]*[[{]/.test(text)) return null;
  try {
    const inside = new Map<string, string>();
    for (const { field, text: value } of valuesIn(JSON.parse(text), spot.field)) {
      const key = keyOf({ ...spot, field });
      if (!inside.has(key)) inside.set(key, value);
    }
    return inside;
  } catch { return null; }
}

/**
 * True when an attempt sent exactly what the form held. The two are written down differently in a few places, and only those are
 * allowed for; the texts themselves have to agree sign for sign.
 */
export function wasSentFrom(sent: TextParts, form: TextParts): boolean {
  if (!form.messages.length && !form.surfaces.size) return false;
  if (!form.surfaces.size) {
    // A chat may have gone on since, and still began with this.
    if (sent.surfaces.size || !form.messages.every((text, index) => sent.messages[index] === text)) return false;
  } else {
    if (!form.opened.size && sent.longest !== form.longest) return false;
    // Beside surfaces, an attempt can hold the user's own request to the agent, which nobody typed in the form.
    if (form.messages.length && (sent.messages.length !== form.messages.length || !form.messages.every((text, index) => sent.messages[index] === text))) return false;
  }
  return surfacesAgree(sent, form) && identityAgrees(sent, form);
}

function surfacesAgree(sent: TextParts, form: TextParts): boolean {
  const theirs = new Map(sent.surfaces);
  for (const [key, mine] of form.surfaces) {
    const other = theirs.get(key), inside = form.opened.get(key);
    theirs.delete(key);
    if (other !== undefined) {
      if (other !== mine && inside?.get(key) !== other) return false;
    } else if (inside) {
      // All of what is in it, each under its own name. Nothing at all for an empty list.
      for (const [part, text] of inside) {
        if (theirs.get(part) !== text) return false;
        theirs.delete(part);
      }
    } else if (mine !== 'false') return false;
  }
  return [...theirs.values()].every(text => text === 'false');
}

/** The two sides name your outside identity differently, and the page can fill in part of it by itself. So a name only one side
 *  knows does not count, but one both know has to agree. */
function identityAgrees(sent: TextParts, form: TextParts): boolean {
  return form.identity.filter(mine => mine.name).every(mine => {
    let twins = sent.identity.filter(one => one.name === mine.name);
    if (!twins.length) {
      const close = sent.identity.filter(one => one.name && (mine.name.startsWith(one.name) || one.name.startsWith(mine.name)))
        .reduce<{ name: string; text: string } | null>((best, one) => best && best.name.length >= one.name.length ? best : one, null);
      // Something with a box of its own under its full name is not the shorter one's twin.
      twins = close && !form.identity.some(one => one.name === close.name) ? [close] : [];
    }
    return !twins.length || twins.some(one => one.text === mine.text);
  });
}
