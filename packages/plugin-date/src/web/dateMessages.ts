/**
 * User-facing text of <str-date-input> and <str-date-view>. Apps can override any of it
 * with the components' `messages` property (e.g. for translations).
 */
export interface DateMessages {
  start: string;
  end: string;
  /** Button that shows the end input */
  addEnd: string;
  removeEnd: string;
  timeZone: string;
  /** The place is in another time zone than the times: offered, with a button per reading */
  placeZone: (tzid: string) => string;
  /** The button: the times as they are, at the place */
  placeClock: (text: string) => string;
  /** The button: the same moment, at the place's clock */
  placeMoment: (text: string) => string;
  /** Shown while the end is before the start */
  endBeforeStart: string;
  /** Shown while the time zone isn't one the browser knows; the typed zone follows */
  unknownTimeZone: (tzid: string) => string;
  /** <str-date-view>: the same time in the viewer's zone, next to the event's own */
  yourTime: (time: string) => string;
  /** <str-date-view>: a time without a zone of its own, shown in the viewer's */
  inYourTime: string;
  /** <str-date-view>: after a time zone guessed from the place (the event doesn't say its zone) */
  zoneGuessed: string;
}

export const DEFAULT_DATE_MESSAGES: DateMessages = {
  start: 'Start',
  end: 'End',
  addEnd: 'Add end',
  removeEnd: 'Remove end',
  timeZone: 'Time zone',
  placeZone: (tzid) => `The place is in another time zone: ${tzid}. When is it there?`,
  placeClock: (text) => `${text} (as written)`,
  placeMoment: (text) => `${text} (same moment)`,
  endBeforeStart: 'The end is before the start',
  unknownTimeZone: (tzid) => `Unknown time zone: ${tzid}. Pick one from the list`,
  yourTime: (time) => `Your time: ${time}`,
  inYourTime: 'your time',
  zoneGuessed: 'guessed from the place',
};
