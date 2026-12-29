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
  /** The reader's own follow list as the people filter */
  youFollow: string;
}

export const DEFAULT_LIST_FILTERS_MESSAGES: ListFiltersMessages = {
  label: 'Filters',
  names: {
    authors: 'People',
    area: 'Place',
    topic: 'Topic',
    calendar: 'Calendar',
    links: 'About',
    rsvp: 'Going',
  },
  placeholders: {
    authors: 'npub…, or a list of people (30000:…)',
    area: 'A town, e.g. Berlin',
    topic: 'A topic, e.g. punk',
    calendar: 'A calendar (31924:…)',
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
  youFollow: 'you follow',
};
