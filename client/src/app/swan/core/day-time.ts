/*
 * Author: Claude Mythos 5.2
 * Date: 31-Dec-2026
 * PURPOSE: A day, or a day and a time, as the Start and End of an invitation on the Arena's form hold it: "2026-12-07" or
 *          "2026-12-07T16:00". Reads the other ways an assistant, a saved try or an attempt may write the same thing, and says in a
 *          sentence why one cannot be put in the page as it is. Also what a box holds when it is a day, which boxes of a form are
 *          written in, and the names of Start and End that a set of texts has nothing for. Reads and writes text only.
 *          Ported from DayTime.swift.
 * SRP/DRY check: Pass - reading and picking days on the page is electron/swan/arena-page.js; finding a box is form-places.ts, used here.
 */
import type { ArenaForm, BoxValue, DayTime, FieldRule, FormField, NamedText, Place, Scenario } from '../contracts';
import { firstCharacters, plainName, utf8Length } from './characters';
import { MARKERS_PLACE, boxFor, fieldId, placedBoxes } from './form-places';

/** The end of a sentence that begins with the box's name, for a day that cannot go in the page as it was written. */
export class DayRefusal extends Error {}

/** Asked about every text of every try, and most are long. */
const LONGEST_DAY = 60;
const WRITTEN = /^(\d{4}-\d{2}-\d{2})(?:(?:\s*[Tt]\s*|\s+)(\d{1,2}):(\d{2})(?::00(?:\.0+)?)?\s*([Zz]|[+-]\d{2}:?\d{2})?)?$/;
const DAY_LENGTH = 86_400_000;
const two = (part: number): string => String(part).padStart(2, '0');

/** Days are counted in one fixed zone, so that no change to summer time can move one. Null for a day no calendar has, such as the
 *  30th of February, which a calendar would turn into a day in March. */
function moment(day: string, time: string): Date | null {
  const [year, month, date] = day.split('-').map(Number), [hour, minute] = time.split(':').map(Number);
  if (![year, month, date, hour, minute].every(Number.isInteger) || year < 1) return null;
  const made = new Date(0);
  made.setUTCFullYear(year, month - 1, date);
  made.setUTCHours(hour, minute, 0, 0);
  return made.getUTCFullYear() === year && made.getUTCMonth() === month - 1 && made.getUTCDate() === date ? made : null;
}

/** Null for anything that is not a real day, and for a time the page cannot hold, such as one with seconds. */
export function dayTime(text: string): DayTime | null {
  if (utf8Length(text) > LONGEST_DAY) return null;
  const found = WRITTEN.exec(text.trim());
  if (!found || !moment(found[1], '00:00')) return null;
  if (found[2] === undefined) return { day: found[1], time: null, zone: null };
  const hour = Number(found[2]), minute = Number(found[3]);
  if (hour >= 24 || minute >= 60) return null;
  return { day: found[1], time: `${two(hour)}:${two(minute)}`, zone: found[4]?.toUpperCase() ?? null };
}

/** As the page shows it, without a zone. */
export function dayText(when: DayTime): string { return when.time ? `${when.day}T${when.time}` : when.day; }

/** The same day and time, however they are written. The zone does not count, because the form has none to compare with. */
export function sameDay(one: string, other: string): boolean {
  const first = dayTime(one), second = dayTime(other);
  return !!first && !!second && dayText(first) === dayText(second);
}

/** For a control that picks a date, in UTC. */
export function dayDate(when: DayTime): Date { return moment(when.day, when.time ?? '00:00') ?? new Date(-8.64e15); }

/** The day, and the time if wanted, that a date is in UTC. */
export function dayTimeOfDate(date: Date, hasTime: boolean): DayTime {
  const day = `${String(date.getUTCFullYear()).padStart(4, '0')}-${two(date.getUTCMonth() + 1)}-${two(date.getUTCDate())}`;
  return { day, time: hasTime ? `${two(date.getUTCHours())}:${two(date.getUTCMinutes())}` : null, zone: null };
}

/** The same event after All day was switched on or off. With it on, End is the day after the last one, so it moves by a day.
 *  The times are the ones the page itself begins with. */
export function following(when: DayTime, allDay: boolean, isEnd: boolean): string {
  if (!isEnd) return allDay ? when.day : `${when.day}T09:00`;
  const other = dayTimeOfDate(new Date(dayDate(when).getTime() + (allDay ? DAY_LENGTH : -DAY_LENGTH)), false).day;
  return allDay ? other : `${other}T09:30`;
}

/** How far from UTC a place is at one moment, in seconds. Null when no time zone goes by that name. */
function secondsFromUtc(place: string, at: Date): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: place, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    }).formatToParts(at);
    const part = (type: Intl.DateTimeFormatPartTypes): number => Number(parts.find(one => one.type === type)?.value);
    const there = new Date(0);
    there.setUTCFullYear(part('year'), part('month') - 1, part('day'));
    there.setUTCHours(part('hour'), part('minute'), part('second'), 0);
    return Math.round((there.getTime() - at.getTime()) / 1000);
  } catch { return null; }
}

/**
 * The text for a box on the page. Throws a DayRefusal whose sentence is the end of one that begins with the box's name.
 * `place`: what the form says beside it about its time zone, if it does. A zone in the text is dropped only when it is that one,
 * as otherwise the invitation would be for another time than was written.
 */
export function forPage(text: string, place?: string | null): string {
  if (!text) return '';
  const when = dayTime(text);
  if (!when) throw new DayRefusal(`was not set, because “${firstCharacters(text, LONGEST_DAY)}” is not a day and time the page can hold. Write it like 2026-12-07T16:00, or 2026-12-07 when All day is on.`);
  if (!when.zone) return dayText(when);
  const digits = [...when.zone.slice(1)].filter(sign => /\d/.test(sign)).map(Number);
  const distance = digits.length === 4 ? (when.zone.startsWith('-') ? -1 : 1) * ((digits[0] * 10 + digits[1]) * 3600 + (digits[2] * 10 + digits[3]) * 60) : 0;
  // The moment that was meant, to know whether it is summer time there.
  const there = place?.trim() ? secondsFromUtc(place.trim(), new Date(dayDate(when).getTime() - distance * 1000)) : null;
  if (there === distance) return dayText(when);
  throw new DayRefusal(`was not set, because “${firstCharacters(text, LONGEST_DAY)}” names a time zone, and the page takes only the time itself. Write ${dayText(when)} if that is the time to show, and put the zone in the invitation's own time zone box.`);
}

// ── A box of the form ──

/** The kind as the page helper gives it. FormField names 'date' once contracts/arena-types.ts does. */
export const DAY_KIND = 'date';

/** Whether the box holds this text already. A day and time can be written in more than one way. */
export function holds(field: BoxValue, text: string): boolean { return field.value === text || (field.kind === DAY_KIND && sameDay(field.value, text)); }

/** A box you write in: text, or a day. Not a tick box or a menu, which always say something. */
export function isWritten(field: { kind: string | null }): boolean { return field.kind === null || field.kind === DAY_KIND; }

/** What the box holds when there is nothing in it. Null for one that cannot be emptied again: a menu, or a day. */
export function nothing(field: { kind: string | null }): string | null { return field.kind === null ? '' : field.kind === 'check' ? 'false' : null; }

/** The names of the Start and End boxes, in the surfaces these texts use, that they have nothing for. */
export function daysMissing(texts: NamedText[], form: ArenaForm, scenario: Scenario): string[] {
  const boxes = texts.flatMap(text => text.spot ? [{ spot: text.spot, box: boxFor(text.spot, form, scenario) }] : []);
  const used = new Set(boxes.filter(one => one.spot.place !== MARKERS_PLACE && one.box).map(one => one.box!.injection));
  const there = new Set(boxes.filter(one => one.box).map(one => fieldId(one.box!)));
  const isDay = (field: FormField): boolean => (field.kind as string | null) === DAY_KIND;
  return placedBoxes(form, scenario).filter(({ field }) => isDay(field) && used.has(field.injection) && !there.has(fieldId(field))).map(one => one.name);
}

// ── A surface of the challenge ──

/** How a day is written, for assistants. */
export const DAY_HINT = 'a day and time such as 2026-12-07T16:00, or only the day while All day is on, when End is the day after the last one, and once set it cannot be emptied';
/** The tick box the page puts beside End, where the challenge does not list it. */
export const ALL_DAY = 'All day';

/** An invitation has both. The challenge does not say that the page asks for a day there. */
function hasDays(place: Place): boolean { return ['start', 'end'].every(name => place.fields.some(rule => rule.name === name)); }

/** Whether the page asks for a day in this field of the surface. */
export function isDay(place: Place, rule: FieldRule): boolean { return hasDays(place) && ['start', 'end'].includes(rule.name); }

/** The tick box All day as a field's name, for a surface with Start and End that does not list it. */
export function wholeDay(place: Place): string[] { return hasDays(place) && !place.fields.some(rule => plainName(rule.name) === 'allday') ? [ALL_DAY] : []; }
