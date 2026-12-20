/**
 * User-facing text of <str-removable-chip>, with English defaults. Apps override any of it with
 * its `messages` property (e.g. translations).
 */
export interface RemovableChipMessages {
  /** The × button's accessible name, given the chip's text */
  remove: (text: string) => string;
}

export const DEFAULT_REMOVABLE_CHIP_MESSAGES: RemovableChipMessages = {
  remove: (text) => `Remove ${text}`,
};
