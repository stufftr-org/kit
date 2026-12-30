/** When a NIP-52 calendar event takes place, from its tags */

import { tagValue } from '@stufftr/core/nostr/tags';
import { TIMED_EVENT_KIND } from './core';
import { dateOfDayNumber, dayNumberOfDate } from './dateValue';

const SECONDS_PER_DAY = 86400;
const UNIX_PATTERN = /^\d+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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

/** When an event takes place, from its `start`/`end` tags; undefined without a valid start */
export const eventTiming = (event: { kind: number; tags: string[][] }): EventTiming | undefined => {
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
