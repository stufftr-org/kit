/**
 * @stufftr/calendar - Core entrypoint
 *
 * NIP-52 calendars without UI: the calendar event manifest, agenda and month windows, RSVPs
 * (31925), calendars (31924), duplicate checks. iCalendar is '@stufftr/calendar/ics';
 * the elements are '@stufftr/calendar/web'. The date field itself is @stufftr/plugin-date.
 */
export {
  type AgendaDay,
  type AgendaWindow,
  agendaDayTags,
  agendaFilter,
  type CalendarEventLike,
  DEFAULT_AGENDA_DAYS,
  eventDates,
  eventTimeZone,
  formatAgendaDate,
  formatWindowRange,
  groupEventsByDay,
  latestByAddress,
  shiftWindow,
  todayIn,
  windowDates,
} from './agenda';
export { type EventTiming, eventTiming } from '@stufftr/plugin-date';
export { type AgendaItem, agendaItem } from './agendaItem';
export {
  type AgendaSummary,
  type AgendaSummaryOptions,
  type AgendaTextOptions,
  agendaSummary,
  agendaText,
  type SummaryDay,
} from './agendaShare';
export {
  AGENDA_LIMIT,
  type AgendaFilter,
  type AgendaQuery,
  agendaFilters,
  isInAgenda,
  type ResolvedAgenda,
  resolveAgenda,
} from './agendaQuery';
export { type RsvpFilter, readRsvpFilter } from './rsvpFilter';
export { CALENDAR_EVENT_ENVELOPE, CALENDAR_EVENT_MANIFEST } from './calendarManifest';
export { publishesCalendarEvents } from './calendars';
export { fetchEventsAsIcs, fetchIcsRefs } from './icsRelays';
export { type IcsRef, icsDescription } from './icsText';
export {
  agendaWindowFor,
  formatMonth,
  monthGrid,
  monthOf,
  monthWindow,
  shiftMonth,
  weekdayNames,
  weekStartOf,
} from './month';
export {
  isCalendarEventAddress,
  peopleByStatus,
  RSVP_KIND,
  RSVP_STATUSES,
  type RsvpLike,
  type RsvpStatus,
  type RsvpSummary,
  rsvpEvent,
  rsvpFilter,
  answersByAddress,
  rsvpsByFilter,
  summarizeRsvps,
  type UnsignedRsvp,
  withAnswer,
} from './rsvp';
export { fetchRsvps, fetchRsvpsBy, publishRsvp, type RsvpRelayOptions } from './rsvpRelays';
export {
  DEFAULT_EVENT_DUPLICATE_MESSAGES,
  type EventDuplicateMessages,
} from './duplicateMessages';
export {
  type DuplicateReason,
  duplicateFilters,
  duplicateTitle,
  type EventDuplicate,
  type EventFacts,
  eventDuplicates,
  eventFacts,
  findEventDuplicates,
  isLikelyDuplicate,
  similarEventsText,
} from './duplicates';
export { type EventDifference, eventDifferences } from './eventDifferences';
export {
  copyAfter,
  fileChanges,
  type FoundEvents,
  type ImportChoice,
  type ImportCopy,
  type ImportDifference,
  type ImportEntry,
  type ImportStatus,
  type ImportStep,
  importEntry,
  importStep,
  isPastDraft,
  valuesWithTaken,
} from './importEntries';
export {
  findImportEntries,
  type ImportedEvent,
  type ImportFailure,
  type ImportReport,
  type ImportRun,
  type ImportTarget,
  loadImportTarget,
  publishImport,
} from './importPublish';
export {
  createImportStore,
  type ImportProblem,
  type ImportRow,
  type ImportState,
  type ImportStore,
  type ImportStoreOptions,
  importRows,
  type NewImportAction,
} from './importStore';
export { fromSource, importedFilter, sameUrl } from './imported';
export {
  type EventDraft,
  type SimilarEvent,
  similarEvents,
  titleSimilarity,
} from './similar';
export {
  type SuggestedBy,
  type Suggestion,
  suggestedIn,
  suggestionAnswer,
  suggestionComment,
  suggestionsFor,
} from './suggestions';
export {
  type CalendarSuggestions,
  declineSuggestion,
  fetchCalendar,
  fetchFollowedCalendars,
  fetchSuggestions,
  hideSuggestion,
  type SuggestionRelayOptions,
  suggestEvent,
} from './suggestionRelays';
