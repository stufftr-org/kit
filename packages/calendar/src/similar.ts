/**
 * @stufftr/plugin-date - Finding an event that already exists
 *
 * Before publishing a new calendar event: the events that take place on one of its days with a
 * similar title, so the user can RSVP to that one instead. Ask relays with `agendaFilter` for
 * the days (and `#g` for the area); this ranks what comes back. No DOM dependencies.
 */

import { textWords } from '@stufftr/core/helpers/textNormalize';
import {
  type DateValue,
  dateOfDayNumber,
  dayNumberOfDate,
  defaultTimeZone,
  eventTiming,
} from '@stufftr/plugin-date';
import { type CalendarEventLike, eventDates, latestByAddress } from './agenda';

/** What's known of the event being created: its title and date (the date field's value) */
export interface EventDraft {
  title: string;
  when: DateValue;
}

export interface SimilarEvent<T> {
  event: T;
  /** 0–1: how alike the titles are (shared words) */
  score: number;
}

/** A title's words (core's `textWords`) without short and common ones */
const titleWords = (title: string): Set<string> =>
  new Set(textWords(title).filter((word) => word.length > 2 && !STOP_WORDS.has(word)));

const STOP_WORDS = new Set(['the', 'and', 'with', 'live', 'presents', 'feat', 'los', 'las', 'del']);

/** How alike two titles are: shared words over the words of the shorter title */
export const titleSimilarity = (a: string, b: string): number => {
  const left = titleWords(a);
  const right = titleWords(b);
  const smaller = Math.min(left.size, right.size);
  if (smaller === 0) return 0;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared++;
  return shared / smaller;
};

/** The calendar dates of a draft's date value (start to end, `YYYY-MM-DD`) */
export const draftDates = (when: DateValue): Set<string> => {
  const first = dayNumberOfDate(when.start.slice(0, 10));
  if (first === undefined) return new Set();
  const last = when.end ? (dayNumberOfDate(when.end.slice(0, 10)) ?? first) : first;
  const dates = new Set<string>();
  for (let day = first; day <= Math.max(first, last) && dates.size < 31; day++) {
    dates.add(dateOfDayNumber(day));
  }
  return dates;
};

/** Whether an event takes place on one of the draft's days, in the draft's time zone */
export const sharesDay = (
  when: DateValue,
  event: CalendarEventLike,
  tzid = when.tzid ?? defaultTimeZone()
): boolean => {
  const timing = eventTiming(event);
  const days = draftDates(when);
  return !!timing && eventDates(timing, tzid).some((date) => days.has(date));
};

/**
 * Events sharing a day with the draft whose titles are at least `minScore` alike, most alike
 * first; one version per event
 */
export const similarEvents = <T extends CalendarEventLike>(
  draft: EventDraft,
  events: T[],
  options: { tzid?: string; minScore?: number } = {}
): SimilarEvent<T>[] => {
  const minScore = options.minScore ?? 0.5;
  return latestByAddress(events)
    .flatMap((event) => {
      if (!sharesDay(draft.when, event, options.tzid)) return [];
      const title = event.tags.find((tag) => tag[0] === 'title')?.[1] ?? '';
      const score = titleSimilarity(draft.title, title);
      return score >= minScore ? [{ event, score }] : [];
    })
    .sort((a, b) => b.score - a.score);
};
