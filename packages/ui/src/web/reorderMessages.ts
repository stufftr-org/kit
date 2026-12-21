/**
 * User-facing text of <str-reorder>, with English defaults. Apps override any of it with its
 * `messages` property (e.g. translations).
 */
export interface ReorderMessages {
  moveUp: string;
  moveDown: string;
  remove: string;
}

export const DEFAULT_REORDER_MESSAGES: ReorderMessages = {
  moveUp: 'Move up',
  moveDown: 'Move down',
  remove: 'Remove',
};
