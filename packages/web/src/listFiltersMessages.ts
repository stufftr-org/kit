/**
 * User-facing text of <str-list-filters> (#700), with English defaults. Apps override any of it
 * with its `messages` property (e.g. translations).
 */

import type { AddedFilter, ScopeFilter } from '@stufftr/manifest/listScope';

export interface ListFiltersMessages {
  /** The bar's label (screen readers) */
  label: string;
  names: Record<ScopeFilter, string>;
  /** What to type for a filter's value */
  placeholders: Record<AddedFilter, string>;
  /** Between a filter's conditions, and between filters */
  and: string;
  or: string;
  /** Before the place, which holds for each of several filters */
  andAll: string;
  /** The choice of the two when adding one (screen readers) */
  join: string;
  remove: (what: string) => string;
  add: string;
  addFilter: string;
  cancel: string;
  /** Back to the manifest's filters */
  reset: string;
  /** The spam filter, on while the list is widened */
  spam: string;
  spamOff: string;
  /** The reader, and their own follow list, as people */
  you: string;
  youFollow: string;
  /** Whose posts or answers: the choice's label (screen readers), and the choices */
  who: string;
  whoNames: Record<'me' | 'follows' | 'other', string>;
  /** Which answers to an event: the choice's label, and what each is called (NIP-52's status) */
  answer: string;
  answers: Readonly<Record<string, string>>;
  /** "Mine" was chosen, but nobody is signed in */
  signIn: string;
  /** Opens what the lines don't tell */
  details: string;
  since: (day: string) => string;
  until: (day: string) => string;
}

export const DEFAULT_LIST_FILTERS_MESSAGES: ListFiltersMessages = {
  label: 'Filters',
  names: {
    authors: 'People',
    area: 'Place',
    topic: 'Topic',
    calendar: 'Calendar',
    links: 'About',
    rsvp: "Who's going",
    postType: 'Post type',
    kind: 'Kind',
    post: 'Post',
    text: 'Text',
    time: 'Written',
  },
  placeholders: {
    authors: 'npub…, or a list of people (30000:…)',
    area: 'A town, e.g. Berlin',
    topic: 'A topic, e.g. punk',
    calendar: 'A calendar (31924:…)',
    rsvp: 'npub…, or a list of people (30000:…)',
    postType: 'A post type, by name or address (30078:…)',
  },
  and: 'and',
  or: 'or',
  andAll: 'and, for all of them,',
  join: 'Shows more (or) or less (and)',
  remove: (what) => `Remove ${what}`,
  add: 'Add',
  addFilter: '+ Filter',
  cancel: 'Cancel',
  reset: 'Reset to the community',
  spam: 'Spam filter',
  spamOff: 'Spam filter off',
  you: 'you',
  youFollow: 'people you follow',
  who: 'Whose',
  whoNames: { me: 'Me', follows: 'People I follow', other: 'Somebody, or a list' },
  answer: 'Answer',
  answers: { accepted: 'going', tentative: 'maybe', declined: 'not going' },
  signIn: 'Sign in first',
  details: 'Details',
  since: (day) => `since ${day}`,
  until: (day) => `until ${day}`,
};
