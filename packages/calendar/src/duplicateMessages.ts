/**
 * What is said about events that may be the one being added, in the form (`StrEventDuplicates`)
 * and before publishing (`similarEventsText`), with English defaults apps can override
 */

import type { DuplicateReason } from './duplicates';

export interface EventDuplicateMessages {
  /** Before the events found */
  found: string;
  /** What to do instead, after them */
  instead: string;
  /** Why an event was found: all but `page` are about events on one of the same days */
  why: (reasons: readonly DuplicateReason[]) => string;
  /** Where the event says something else than the form, by the fields' labels */
  differs: (labels: readonly string[]) => string;
  /** An event without a title */
  untitled: string;
  /** The close button of an opened event */
  close: string;
}

export const DEFAULT_EVENT_DUPLICATE_MESSAGES: EventDuplicateMessages = {
  found: 'Maybe already on Nostr:',
  instead: 'Open it to answer there instead of adding it again.',
  why: (reasons) =>
    [
      ...(reasons.includes('page') ? ['from the same page'] : []),
      ...(reasons.some((reason) => reason !== 'page') ? ['same day'] : []),
      ...(reasons.includes('link') ? ['same link'] : []),
      ...(reasons.includes('title') ? ['similar title'] : []),
      ...(reasons.includes('place') ? ['same place'] : []),
    ].join(', '),
  differs: (labels) => `Says something else: ${labels.join(', ')}`,
  untitled: 'Untitled event',
  close: 'Close',
};
