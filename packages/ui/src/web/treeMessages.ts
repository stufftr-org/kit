/**
 * User-facing text of <str-tree>, with English defaults. Apps override any of it with its
 * `messages` property (e.g. translations).
 */
export interface TreeMessages {
  /** The "+" of an item that holds others: its accessible name */
  addTo: (label: string) => string;
}

export const DEFAULT_TREE_MESSAGES: TreeMessages = {
  addTo: (label) => `Add to ${label}`,
};
