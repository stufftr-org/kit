/**
 * User-facing text of <str-group-input>, with English defaults. Apps override any of it with its
 * `messages` property (e.g. translations). `name` is the group's label.
 */
export interface GroupMessages {
  add: (name: string) => string;
  /** A row's heading */
  row: (name: string, position: number) => string;
  moveUp: string;
  moveDown: string;
  remove: string;
}

export const DEFAULT_GROUP_MESSAGES: GroupMessages = {
  add: (name) => `Add to ${name}`,
  row: (name, position) => `${name} ${position}`,
  moveUp: 'Move up',
  moveDown: 'Move down',
  remove: 'Remove',
};
