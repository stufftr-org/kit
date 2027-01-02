/**
 * @stufftr/calendar/web
 *
 * Importing this module defines the calendar's elements and plugs them into the views
 * (`@stufftr/plugins/views`, `@stufftr/plugins/actions`):
 * - <str-calendar-agenda>: events of a date window or a month, by day
 * - <str-calendar-event>: one event by address, also the kind view of 31922/31923: a post
 *   linking an event shows it
 * - <str-event-duplicates>: in an event's form, events that may be the same one
 * - <str-calendar-import>: publishes a calendar file's events
 * - event actions on events made with calendar manifests: RSVP (<str-rsvp>), Add to calendar
 *   (<str-calendar-save>), and in the "⋯" menu `.ics`, Enhance with AI and Suggest for a calendar
 *   (<str-calendar-suggest>)
 * - <str-calendar-suggestions>: what others suggest for a calendar
 */

// The calendar manifest's fields `@stufftr/web` doesn't register, loaded on demand
import '@stufftr/plugin-date/stub';
import '@stufftr/plugin-venue/stub';
import { ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND } from '@stufftr/plugin-date';
import { publishesCalendarEvents } from './calendars';

import './web/agenda';
import './web/calendarEvent';
import './web/rsvpButtons';
import './web/calendarImport';
import './web/calendarSave';
import './web/eventDuplicates';
import './web/icsDownload';
import './web/eventMenuItems';
import './web/calendarSuggest';
import './web/calendarSuggestions';
// What a dashboard can place
import './components';
import { registerView } from '@stufftr/plugins/views';
import { registerAction } from '@stufftr/plugins/actions';

registerView({
  id: 'str-calendar-event',
  target: { kinds: [ALL_DAY_EVENT_KIND, TIMED_EVENT_KIND] },
  tagName: 'str-calendar-event',
});
registerAction({
  id: 'str-rsvp',
  place: 'event-header',
  tagName: 'str-rsvp',
  matches: publishesCalendarEvents,
});
registerAction({
  id: 'str-calendar-save',
  place: 'event-header',
  tagName: 'str-calendar-save',
  matches: publishesCalendarEvents,
});

export { NostrCalendarAgenda } from './web/agenda';
export { NostrCalendarDays } from './web/agendaDays';
export { type AgendaMessages, DEFAULT_AGENDA_MESSAGES } from './web/agendaMessages';
export { NostrCalendarEvent } from './web/calendarEvent';
export {
  type CalendarImportMessages,
  DEFAULT_CALENDAR_IMPORT_MESSAGES,
} from './web/importMessages';
export { StrCalendarImport } from './web/calendarImport';
export { StrCalendarSave } from './web/calendarSave';
export { DEFAULT_CALENDAR_SAVE_MESSAGES } from './web/calendarMessages';
export { StrCalendarSuggest } from './web/calendarSuggest';
export { StrCalendarSuggestions } from './web/calendarSuggestions';
export { DEFAULT_SUGGESTION_MESSAGES, type SuggestionMessages } from './web/suggestionMessages';
export { StrEventDuplicates } from './web/eventDuplicates';
export { StrIcsDownload } from './web/icsDownload';
export { DEFAULT_ICS_MESSAGES, type IcsMessages } from './web/icsMessages';
export { StrRsvp } from './web/rsvpButtons';
export { DEFAULT_RSVP_MESSAGES, type RsvpMessages } from './web/rsvpMessages';
