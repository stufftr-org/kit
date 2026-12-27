/** User-facing text of <str-app-nav>, with English defaults apps can override */

export interface AppNavMessages {
  /** What the menu is, for screen readers */
  label: string;
  /** The search box */
  search: string;
  /** Finds something that isn't in the menu yet: a person, a manifest */
  new: string;
  pinned: string;
  pin: string;
  unpin: string;
  /** An open manifest that isn't in the menu for good, and one that is */
  save: string;
  remove: string;
  /** Saving or removing didn't work */
  failed: (problem: string) => string;
  /** The arrow beside a page's name */
  show: (name: string) => string;
  hide: (name: string) => string;
  /** The "⋯" menu of an entry: its accessible name */
  actionsOf: (name: string) => string;
  today: string;
  yesterday: string;
  /** What a folded entry counts, for screen readers */
  count: (count: number) => string;
}

export const DEFAULT_APP_NAV_MESSAGES: AppNavMessages = {
  label: 'Menu',
  search: 'Search',
  new: 'New',
  pinned: 'Pinned',
  pin: 'Pin',
  unpin: 'Unpin',
  save: 'Save for me',
  remove: 'Remove',
  failed: (problem) => `It didn’t work: ${problem}`,
  show: (name) => `Show ${name}`,
  hide: (name) => `Hide ${name}`,
  actionsOf: (name) => `Options for ${name}`,
  today: 'Today',
  yesterday: 'Yesterday',
  count: (count) => `${count} new`,
};
