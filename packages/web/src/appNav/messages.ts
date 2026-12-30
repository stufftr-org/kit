/** User-facing text of <str-app-nav>, with English defaults apps can override */

export interface AppNavMessages {
  /** What the menu is, for screen readers */
  label: string;
  /** The search box */
  search: string;
  /** Finds something that isn't in the menu yet: a person, a manifest */
  new: string;
  /** In "New": a manifest or a post as JSON, pasted or from a file */
  openJson: string;
  pinned: string;
  pin: string;
  unpin: string;
  /** In a post's "⋯" menu */
  pinPost: string;
  /** Beside a pinned post that goes by itself */
  until: (date: string) => string;
  /** Keep a manifest found in "New" in the menu, and take it out again */
  add: string;
  remove: string;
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
  openJson: 'From JSON or a file',
  pinned: 'Pinned',
  pin: 'Pin',
  unpin: 'Unpin',
  pinPost: 'Pin to the menu',
  until: (date) => `until ${date}`,
  add: 'Add to the menu',
  remove: 'Remove from the menu',
  show: (name) => `Show ${name}`,
  hide: (name) => `Hide ${name}`,
  actionsOf: (name) => `Options for ${name}`,
  today: 'Today',
  yesterday: 'Yesterday',
  count: (count) => `${count} new`,
};
