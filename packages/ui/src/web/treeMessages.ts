/**
 * User-facing text of <str-tree>, with English defaults. Apps override any of it with its
 * `messages` property (e.g. translations).
 */
export interface TreeMessages {
  /** The "+" of an item that holds others: its accessible name */
  addTo: (label: string) => string;
  /** The "⋯" menu of an item with actions: its accessible name */
  actionsOf: (label: string) => string;
  /** What an item counts (`count`), for screen readers */
  count: (count: number) => string;
}

export const DEFAULT_TREE_MESSAGES: TreeMessages = {
  addTo: (label) => `Add to ${label}`,
  actionsOf: (label) => `Options for ${label}`,
  count: (count) => `${count} new`,
};
