/** User-facing text of <str-calendar-suggest> and <str-calendar-suggestions> */
export interface SuggestionMessages {
  /** The item in an event's "⋯" menu */
  menuItem: string;
  /** Over the calendars to choose from */
  whichCalendar: string;
  /** What can be typed: part of a name, or an address */
  find: string;
  loading: string;
  /** No calendar of the people the user follows (that hasn't the event), or none with that name */
  noCalendars: string;
  notFound: string;
  /** The event is in the calendar pasted already */
  inCalendar: string;
  untitled: string;
  /** The free text of the comment */
  note: string;
  /** It is a public comment, and the owner decides */
  hint: string;
  suggest: string;
  suggested: (calendar: string) => string;
  /** Heading of what is suggested for a calendar */
  heading: string;
  none: string;
  noCalendar: string;
  /** Before the people who suggest an event */
  by: string;
  /** Its author asked for it */
  request: string;
  add: string;
  added: string;
  /** Hides it at once and tells nobody */
  decline: string;
  /** Opens the line for a public answer */
  answer: string;
  answerLabel: string;
  sendAnswer: string;
  /** Declines with a 👎 everybody sees */
  thumbsDown: string;
  cancel: string;
  /** Those by people the owner doesn't follow, folded */
  others: (count: number) => string;
  /** Those the owner declined where everybody sees it, folded */
  declined: (count: number) => string;
  /** The owner's answer */
  ownerSaid: (text: string) => string;
  /** What the private note of those declined is called in the user's storage */
  keptAs: string;
  failed: (reason: string) => string;
}

export const DEFAULT_SUGGESTION_MESSAGES: SuggestionMessages = {
  menuItem: 'Suggest for a calendar',
  whichCalendar: 'Calendars of people you follow',
  find: 'Name, or paste a calendar’s address (naddr1…)',
  loading: 'Loading…',
  noCalendars: 'None found. You can paste a calendar’s address.',
  notFound: 'No calendar at this address',
  inCalendar: 'The event is in this calendar already',
  untitled: 'Untitled calendar',
  note: 'Why? (optional)',
  hint: 'This is a public comment on the calendar. Its owner decides whether to add the event.',
  suggest: 'Suggest',
  suggested: (calendar) => `Suggested for “${calendar}”. Its owner decides.`,
  heading: 'Suggested, not checked',
  none: 'Nothing suggested',
  noCalendar: 'This calendar wasn’t found',
  by: 'Suggested by',
  request: 'Asked for by its author',
  add: 'Add',
  added: 'Added to the calendar',
  decline: 'Decline',
  answer: 'Answer',
  answerLabel: 'Your answer, public',
  sendAnswer: 'Decline with this answer',
  thumbsDown: 'Decline with 👎, public',
  cancel: 'Cancel',
  others: (count) => `By people the owner doesn’t follow (${count})`,
  declined: (count) => `Declined (${count})`,
  ownerSaid: (text) => `The owner: ${text}`,
  keptAs: 'Suggestions you declined',
  failed: (reason) => `Failed: ${reason}`,
};
