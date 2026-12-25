/**
 * @stufftr/plugin-date - Agenda
 *
 * NIP-52 calendar events by day: the relay filter for a date window (`#D` day tags) and the
 * events of each day of the window, in the viewer's time zone or each event's own. Works on any window, so an
 * agenda list and a month grid share it. No DOM dependencies.
 */

import { formatAddress, isAddressableKind } from '@stufftr/core/nostr/address';
import { tagValue } from '@stufftr/core/nostr/tags';
import {
  ALL_DAY_EVENT_KIND,
  dateOfDayNumber,
  dayNumberOfDate,
  defaultTimeZone,
  guessTimeZoneOfTags,
  isValidTimeZone,
  MAX_DAY_TAGS,
  TIMED_EVENT_KIND,
  unixToWall,
  wallToUnix,
} from '@stufftr/plugin-date';

const SECONDS_PER_DAY = 86400;
const UNIX_PATTERN = /^\d+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Days shown by default */
export const DEFAULT_AGENDA_DAYS = 30;

/** A date window: `days` calendar days from `from` (`YYYY-MM-DD`) in a time zone */
export interface AgendaWindow {
  /** First day, `YYYY-MM-DD`. Default: today in the time zone */
  from?: string;
  /** Number of days, 1–366. Default: DEFAULT_AGENDA_DAYS */
  days?: number;
  /** IANA time zone the days are in. Default: the viewer's */
  tzid?: string;
  /**
   * Timed events on the days and at the times of their own zone (`start_tzid`), e.g. a city's
   * gigs in the city's time wherever the viewer is. Default: in `tzid`
   */
  eventZones?: boolean;
}

/** The parts of an event the agenda reads (a signed Nostr event fits) */
export interface CalendarEventLike {
  kind: number;
  pubkey: string;
  created_at: number;
  tags: string[][];
}

/** When an event takes place */
export interface EventTiming {
  allDay: boolean;
  /** All-day: the first date, `YYYY-MM-DD`; timed: unix seconds as a string */
  start: string;
  /** Unix seconds of the start (all-day: midnight UTC of the first date), for sorting */
  startUnix: number;
  /** All-day: the last date (inclusive); timed: unix seconds of the end (start if none) */
  endUnix: number;
  lastDate?: string;
}

export interface AgendaDay<T> {
  /** `YYYY-MM-DD` in the window's time zone */
  date: string;
  events: T[];
}

/** Today's date (`YYYY-MM-DD`) in a time zone */
export const todayIn = (tzid = defaultTimeZone(), now = Date.now()): string =>
  (unixToWall(Math.floor(now / 1000), tzid) ?? new Date(now).toISOString()).slice(0, 10);

/**
 * The zone an event is shown in: with `eventZones` its own (`start_tzid`), or for a timed event
 * that doesn't say it, the zone guessed from its place (`guessTimeZoneOfTags`: `g`,
 * `i iso3166:`); else the window's
 */
export const eventTimeZone = (event: CalendarEventLike, window: AgendaWindow): string => {
  const tzid = window.tzid ?? defaultTimeZone();
  if (!window.eventZones) return tzid;
  const own = tagValue(event.tags, 'start_tzid')?.trim();
  if (own && isValidTimeZone(own)) return own;
  return (event.kind === TIMED_EVENT_KIND && guessTimeZoneOfTags(event.tags)) || tzid;
};

const resolveWindow = (window: AgendaWindow) => {
  const tzid = window.tzid ?? defaultTimeZone();
  const from = window.from && DATE_PATTERN.test(window.from) ? window.from : todayIn(tzid);
  const days = Math.min(Math.max(Math.floor(window.days ?? DEFAULT_AGENDA_DAYS), 1), MAX_DAY_TAGS);
  const first = dayNumberOfDate(from) ?? dayNumberOfDate(todayIn(tzid)) ?? 0;
  return { tzid, first, last: first + days - 1 };
};

/** The window's dates, `YYYY-MM-DD`, first to last */
export const windowDates = (window: AgendaWindow): string[] => {
  const { first, last } = resolveWindow(window);
  const dates: string[] = [];
  for (let day = first; day <= last; day++) dates.push(dateOfDayNumber(day));
  return dates;
};

/**
 * `D` tag values to ask relays for: the UTC days the window's local days touch (timed events
 * are tagged by UTC day), plus the window's own calendar dates (all-day events by date). With
 * `eventZones` a day more on each side: events' zones are up to 14 hours from UTC.
 */
export const agendaDayTags = (window: AgendaWindow): string[] => {
  const { tzid, first, last } = resolveWindow(window);
  const startUnix = wallToUnix(dateOfDayNumber(first), tzid);
  const endUnix = wallToUnix(dateOfDayNumber(last + 1), tzid);
  const utcFirst = startUnix === undefined ? first : Math.floor(startUnix / SECONDS_PER_DAY);
  const utcLast = endUnix === undefined ? last : Math.floor((endUnix - 1) / SECONDS_PER_DAY);
  const margin = window.eventZones ? 1 : 0;
  const tags: string[] = [];
  for (
    let day = Math.min(first, utcFirst) - margin;
    day <= Math.max(last, utcLast) + margin;
    day++
  ) {
    tags.push(String(day));
  }
  return tags;
};

/** Relay filter for the calendar events of a window */
export const agendaFilter = (
  window: AgendaWindow,
  kinds: number[] = [ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND]
): { kinds: number[]; '#D': string[] } => ({ kinds, '#D': agendaDayTags(window) });

/** When an event takes place, from its `start`/`end` tags; undefined without a valid start */
export const eventTiming = (event: CalendarEventLike): EventTiming | undefined => {
  const start = tagValue(event.tags, 'start')?.trim();
  if (!start) return undefined;
  const end = tagValue(event.tags, 'end')?.trim();
  if (event.kind !== TIMED_EVENT_KIND && DATE_PATTERN.test(start)) {
    const firstDay = dayNumberOfDate(start);
    if (firstDay === undefined) return undefined;
    // NIP-52 all-day ends are exclusive
    const endDay = end && DATE_PATTERN.test(end) ? dayNumberOfDate(end) : undefined;
    const lastDay = endDay !== undefined && endDay > firstDay ? endDay - 1 : firstDay;
    return {
      allDay: true,
      start,
      startUnix: firstDay * SECONDS_PER_DAY,
      endUnix: (lastDay + 1) * SECONDS_PER_DAY,
      lastDate: dateOfDayNumber(lastDay),
    };
  }
  if (!UNIX_PATTERN.test(start)) return undefined;
  const startUnix = Number(start);
  const endUnix = end && UNIX_PATTERN.test(end) ? Math.max(Number(end), startUnix) : startUnix;
  return { allDay: false, start, startUnix, endUnix };
};

/** The dates (`YYYY-MM-DD`, in the time zone for timed events) an event takes place on */
export const eventDates = (timing: EventTiming, tzid = defaultTimeZone()): string[] => {
  const firstDate = timing.allDay ? timing.start : unixToWall(timing.startUnix, tzid);
  // An end at midnight doesn't reach into that day
  const lastMoment = Math.max(timing.startUnix, timing.endUnix - 1);
  const lastDate = timing.allDay ? timing.lastDate : unixToWall(lastMoment, tzid);
  const first = firstDate ? dayNumberOfDate(firstDate.slice(0, 10)) : undefined;
  const last = lastDate ? dayNumberOfDate(lastDate.slice(0, 10)) : undefined;
  if (first === undefined) return [];
  const dates: string[] = [];
  for (let day = first; day <= Math.max(first, last ?? first); day++) {
    dates.push(dateOfDayNumber(day));
    if (dates.length >= MAX_DAY_TAGS) break;
  }
  return dates;
};

/** Newest version of each addressable event (`kind:pubkey:d`); others pass as they are */
export const latestByAddress = <T extends CalendarEventLike>(events: T[]): T[] => {
  const latest = new Map<string, T>();
  const order: string[] = [];
  events.forEach((event, index) => {
    const dTag = isAddressableKind(event.kind) ? tagValue(event.tags, 'd')?.trim() : undefined;
    const key = dTag === undefined ? `#${index}` : formatAddress({ ...event, d: dTag });
    const existing = latest.get(key);
    if (!existing) order.push(key);
    if (!existing || event.created_at > existing.created_at) latest.set(key, event);
  });
  return order.flatMap((key) => latest.get(key) ?? []);
};

/**
 * The window's days that have events, each with its events: all-day ones first, then by start.
 * An event spanning several days is listed on each of them; versions of one event count once.
 */
export const groupEventsByDay = <T extends CalendarEventLike>(
  events: T[],
  window: AgendaWindow
): AgendaDay<T>[] => {
  const dates = windowDates(window);
  const byDate = new Map<string, { event: T; timing: EventTiming }[]>(
    dates.map((date) => [date, []])
  );
  for (const event of latestByAddress(events)) {
    const timing = eventTiming(event);
    if (!timing) continue;
    for (const date of eventDates(timing, eventTimeZone(event, window)))
      byDate.get(date)?.push({ event, timing });
  }
  return dates.flatMap((date) => {
    const entries = byDate.get(date) ?? [];
    if (entries.length === 0) return [];
    entries.sort(
      (a, b) =>
        Number(b.timing.allDay) - Number(a.timing.allDay) || a.timing.startUnix - b.timing.startUnix
    );
    return [{ date, events: entries.map((entry) => entry.event) }];
  });
};

/** A day heading in the locale, e.g. "Wednesday, October 21, 2026" */
export const formatAgendaDate = (date: string, locale?: string): string => {
  const day = dayNumberOfDate(date);
  return day === undefined
    ? date
    : new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: 'UTC' }).format(
        new Date(day * SECONDS_PER_DAY * 1000)
      );
};

/**
 * The first day of the window `steps` windows later (negative: earlier), e.g. the next 30 days.
 * With `steps` 0, the window's own first day (today when it has none).
 */
export const shiftWindow = (window: AgendaWindow, steps: number): string => {
  const { first, last } = resolveWindow(window);
  return dateOfDayNumber(first + steps * (last - first + 1));
};

/** The window's dates as a range in the locale, e.g. "Oct 21 – Nov 19, 2026" */
export const formatWindowRange = (window: AgendaWindow, locale?: string): string => {
  const { first, last } = resolveWindow(window);
  const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const toDate = (day: number) => new Date(day * SECONDS_PER_DAY * 1000);
  return first === last
    ? format.format(toDate(first))
    : format.formatRange(toDate(first), toDate(last));
};
