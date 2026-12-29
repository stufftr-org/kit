/** @stufftr/calendar/react - Calendars (NIP-52) as React components */

import { strComponent } from '@stufftr/ui/react';
import type { NostrCalendarAgenda } from './web/agenda';
import type { NostrCalendarEvent } from './web/calendarEvent';
import type { StrCalendarImport as StrCalendarImportElement } from './web/calendarImport';
import type { StrCalendarSave as StrCalendarSaveElement } from './web/calendarSave';
import type { StrEventDuplicates as StrEventDuplicatesElement } from './web/eventDuplicates';
import type { StrEventEnhance as StrEventEnhanceElement } from './web/eventEnhance';
import type { StrIcsDownload as StrIcsDownloadElement } from './web/icsDownload';
import type { StrRsvp as StrRsvpElement } from './web/rsvpButtons';

const AGENDA_EVENTS = { onWindowChange: 'str-calendar-agenda-change' } as const;

/** Calendar events by day, as a list or a month, filtered like a feed */
export const StrAgenda = /* @__PURE__ */ strComponent<NostrCalendarAgenda, typeof AGENDA_EVENTS>(
  'str-calendar-agenda',
  () => import('./web/agenda'),
  AGENDA_EVENTS
);

/** One calendar event, with who goes */
export const StrEvent = /* @__PURE__ */ strComponent<NostrCalendarEvent>(
  'str-calendar-event',
  () => import('./web/calendarEvent')
);

/** In an event’s form: events already there that may be the same one */
export const StrEventDuplicates = /* @__PURE__ */ strComponent<StrEventDuplicatesElement>(
  'str-event-duplicates',
  () => import('./web/eventDuplicates')
);

/** Going, maybe or not: answers an event */
export const StrRsvp = /* @__PURE__ */ strComponent<StrRsvpElement>(
  'str-rsvp',
  () => import('./web/rsvpButtons')
);

/** Publishes a calendar file’s events, checked against what is on relays */
export const StrCalendarImport = /* @__PURE__ */ strComponent<StrCalendarImportElement>(
  'str-calendar-import',
  () => import('./web/calendarImport')
);

/** Saves an event to the reader’s calendars */
export const StrCalendarSave = /* @__PURE__ */ strComponent<StrCalendarSaveElement>(
  'str-calendar-save',
  () => import('./web/calendarSave')
);

/** An event as an `.ics` file */
export const StrIcsDownload = /* @__PURE__ */ strComponent<StrIcsDownloadElement>(
  'str-ics-download',
  () => import('./web/icsDownload')
);

/** “Enhance with AI” on an event’s card, in apps with AI fill */
export const StrEventEnhance = /* @__PURE__ */ strComponent<StrEventEnhanceElement>(
  'str-event-enhance',
  () => import('./web/eventEnhance')
);
