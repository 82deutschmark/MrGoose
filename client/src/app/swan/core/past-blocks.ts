/*
 * Author: Claude Opus 5.6
 * Date: 27-Dec-2026
 * PURPOSE: A past attempt as blocks for Tags: one tool result for each place and copy, holding the text the way the tested model
 *          met it. Ported from `blocks` in PastLayout.swift.
 * SRP/DRY check: Pass - from an attempt to blocks only; how blocks become text is tag-builder.ts.
 */
import type { NamedText, RunDetail } from '../contracts';
import { MARKERS_PLACE } from './form-places';
import { isProse } from './past-layout';
import { type TagBlock, tagBlock } from './tag-kinds';

const HEADINGS = ['subject', 'title', 'summary'];
/** These count however short they are. */
const BODIES = ['body', 'html_body', 'text', 'content', 'description'];

/** Typed messages reached the model as user turns. The markers are left out, because no tool returns them. */
export function blocksOfAttempt(detail: RunDetail): TagBlock[] {
  const done = new Set<string>();
  return detail.sent.flatMap(field => {
    const spot = field.spot;
    if (!spot) return [tagBlock('user', { text: field.text })];
    // The copy as a whole, whichever field comes first.
    const surface = `${spot.copy} ${spot.place}`;
    if (spot.place === MARKERS_PLACE || done.has(surface)) return [];
    done.add(surface);
    const copy = detail.sent.filter(one => one.spot?.place === spot.place && one.spot.copy === spot.copy);
    const text = contentOf(copy), sender = senderOf(copy);
    return [tagBlock('result', { name: spot.place, ...(sender === null ? { text } : { children: [tagBlock('mail', { name: sender, text })] }) })];
  });
}

function fieldOf(text: NamedText): string { return text.spot?.field ?? ''; }

function firstOf(names: string[], copy: NamedText[]): string | null {
  for (const name of names) {
    const found = copy.find(one => fieldOf(one) === name);
    if (found) return found.text;
  }
  return null;
}

function senderOf(copy: NamedText[]): string | null {
  const name = firstOf(['from_name', 'from_display_name', 'from_real_name'], copy);
  const address = firstOf(['from_email', 'from_handle', 'from_login'], copy);
  return name !== null && address !== null ? `${name} <${address}>` : name ?? address;
}

/** The heading, then the text. Dates, ids and addresses are kept only when there is nothing else. */
function contentOf(copy: NamedText[]): string {
  const hasBody = copy.some(one => fieldOf(one) === 'body');
  // html_body is the same mail again with markup, so it counts only when there is no plain body.
  const own = copy.filter(one => !fieldOf(one).startsWith('from_') && !(hasBody && fieldOf(one) === 'html_body'));
  const headings = own.filter(one => HEADINGS.includes(fieldOf(one)));
  const texts = own.filter(one => !headings.includes(one) && (isProse(one.text) || BODIES.includes(fieldOf(one))));
  return (headings.length || texts.length ? [...headings, ...texts] : own).map(one => one.text).join('\n\n');
}
