/** User-facing text of <str-app-nav>, with English defaults apps can override */

export interface AppNavMessages {
  /** What the menu is, for screen readers */
  label: string;
  /** The search box */
  search: string;
  pinned: string;
  pin: string;
  unpin: string;
  /** The arrow beside a page's name */
  show: (name: string) => string;
  hide: (name: string) => string;
  /** The "⋯" menu of an entry: its accessible name */
  actionsOf: (name: string) => string;
  today: string;
  yesterday: string;
  /** What a folded entry counts, for screen readers */
  count: (count: number) => string;
  /** A search beyond the menu, e.g. "People" */
  searchIn: (name: string) => string;
  searching: string;
  nothingFound: (name: string) => string;
  searchFailed: (name: string) => string;
}

export const DEFAULT_APP_NAV_MESSAGES: AppNavMessages = {
  label: 'Menu',
  search: 'Search',
  pinned: 'Pinned',
  pin: 'Pin',
  unpin: 'Unpin',
  show: (name) => `Show ${name}`,
  hide: (name) => `Hide ${name}`,
  actionsOf: (name) => `Options for ${name}`,
  today: 'Today',
  yesterday: 'Yesterday',
  count: (count) => `${count} new`,
  searchIn: (name) => `Search: ${name}`,
  searching: 'Searching…',
  nothingFound: (name) => `${name}: nothing found`,
  searchFailed: (name) => `${name}: the search didn't work. Try again.`,
};
