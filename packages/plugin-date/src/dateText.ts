/**
 * @stufftr/plugin-date - A date as text in an update comment (ADR-0030), for people to read and
 * write: `2027-03-05 20:00 – 2027-03-05 23:00 (Europe/Prague)`, `2027-03-05`
 */

import {
  type DateValue,
  hasTime,
  isDateValue,
  isValidTimeZone,
  parseStoredDate,
  valueTimeZone,
} from './dateValue';

export function dateText(value: unknown): string {
  if (!isDateValue(value)) return '';
  const { start, end } = value;
  const said = [start, ...(end ? [end] : [])].map((wall) => wall.replace('T', ' ')).join(' – ');
  return hasTime(start) ? `${said} (${valueTimeZone(value)})` : said;
}

const TEXT = /^(.+?)(?:\s+[–-]\s+(.+?))?(?:\s*\(([^()]+)\))?$/;

/**
 * The date of a text, also of what a tag has (unix seconds), in the zone it names, else the one of
 * the date it replaces; undefined when it is none
 */
export function dateOfText(
  text: string,
  _field?: unknown,
  current?: unknown
): DateValue | undefined {
  const [, from = '', to = '', named = ''] = text.trim().match(TEXT) ?? [];
  if (named && !isValidTimeZone(named)) return undefined;
  const zone = named || (isDateValue(current) ? current.tzid : undefined);
  const wall = (said: string): string => {
    const iso = said.trim().replace(/^(\d{4}-\d{2}-\d{2})\s+(?=\d)/, '$1T');
    return parseStoredDate(iso, zone) ?? iso;
  };
  const start = wall(from);
  const value = {
    start,
    ...(to ? { end: wall(to) } : {}),
    ...(zone && hasTime(start) ? { tzid: zone } : {}),
  };
  return isDateValue(value) ? value : undefined;
}
