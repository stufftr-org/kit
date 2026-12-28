/**
 * User-facing text of <str-calendar-agenda>. Apps can override any of it with the element's
 * `messages` property (e.g. for translations).
 */
export interface AgendaMessages {
  loading: string;
  /** No events in the date window */
  empty: string;
  /** Buttons that move the date window */
  previous: string;
  next: string;
  today: string;
  /** Accessible name of the buttons */
  navigation: string;
  /** Month view: a day's events not listed in its cell */
  moreEvents: (count: number) => string;
  /** A row's time: an all-day event */
  allDay: string;
  /** On the reader's own draft */
  draft: string;
  /** A row's time: a later day of an event that started before */
  continued: string;
  /** Opens / closes an event's full view under its row */
  details: string;
  close: string;
}

export const DEFAULT_AGENDA_MESSAGES: AgendaMessages = {
  loading: 'Loading...',
  empty: 'No events in this period',
  previous: 'Previous',
  next: 'Next',
  today: 'Today',
  navigation: 'Agenda period',
  moreEvents: (count) => `+${count} more`,
  allDay: 'All day',
  draft: 'Draft',
  continued: 'continues',
  details: 'Details',
  close: 'Close',
};
