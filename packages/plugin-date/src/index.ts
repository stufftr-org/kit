/**
 * @stufftr/plugin-date - Core entrypoint
 *
 * Import this for headless usage (validation, serialization, NIP-52 date tags).
 * Import '@stufftr/plugin-date/web' for the input and view components.
 * Calendar events themselves (agenda, RSVP, calendars, iCalendar) are @stufftr/calendar.
 */
export {
  ALL_DAY_EVENT_KIND,
  calendarExtraTags,
  dateActions,
  datePlugin,
  datePrecision,
  dateValueFromTags,
  formatDateValue,
  TIMED_EVENT_KIND,
} from './core';
export { type DateDisplay, dateDisplay, formatValueIn } from './dateDisplay';
export {
  type DatePrecision,
  type DateValue,
  dateOfDayNumber,
  dayNumberOfDate,
  dayNumbers,
  defaultTimeZone,
  isDateValue,
  isValidTimeZone,
  MAX_DAY_TAGS,
  timeZones,
  unixToWall,
  valueTimeZone,
  wallForPrecision,
  wallToUnix,
} from './dateValue';
export { type EventTiming, eventTiming } from './eventTiming';
export {
  guessTimeZone,
  guessTimeZoneOfTags,
  placeZoneOffer,
  type ZoneOffer,
  type ZonePlace,
  zonePlaceOfTags,
} from './zoneGuess';
