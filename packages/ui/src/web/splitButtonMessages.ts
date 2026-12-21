/**
 * User-facing text of <str-split-button>, with English defaults. Apps override any of it with its
 * `messages` property (e.g. translations).
 */
export interface SplitButtonMessages {
  /** The ▾ button's accessible name */
  options: string;
}

export const DEFAULT_SPLIT_BUTTON_MESSAGES: SplitButtonMessages = {
  options: 'More options',
};
