/**
 * @stufftr/cdn - calendar: NIP-52 calendars (<str-calendar-agenda>, <str-calendar-event>,
 * RSVP, Add to calendar, iCalendar).
 */

import '@stufftr/calendar/web';

// Calendars (NIP-52): <str-calendar-agenda>, RSVP, calendars, duplicates, iCalendar
export {
  type AgendaWindow,
  agendaFilter,
  agendaFilters,
  agendaSummary,
  agendaText,
  agendaWindowFor,
  answersByAddress,
  CALENDAR_EVENT_ENVELOPE,
  CALENDAR_EVENT_MANIFEST,
  calendarEventFilters,
  eventDates,
  eventDuplicates,
  eventFacts,
  eventTimeZone,
  eventTiming,
  fetchCalendarItems,
  fetchEventsAsIcs,
  fetchIcsRefs,
  fetchRsvps,
  fetchRsvpsBy,
  findEventDuplicates,
  formatMonth,
  fromSource,
  groupEventsByDay,
  importedFilter,
  isLikelyDuplicate,
  monthGrid,
  monthWindow,
  publishRsvp,
  type RsvpStatus,
  rsvpEvent,
  rsvpsByFilter,
  shiftMonth,
  shiftWindow,
  similarEvents,
  summarizeRsvps,
  titleSimilarity,
  windowDates,
} from '@stufftr/calendar';
export { agendaImage, drawAgendaImage } from '@stufftr/calendar/browser';
export { eventsToIcs, type IcsDraft, icsDTag, icsToDrafts } from '@stufftr/calendar/ics';
