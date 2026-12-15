/**
 * User-facing text of <str-split>, with English defaults. Apps override any of it with its
 * `messages` property (e.g. translations).
 */
export interface SplitMessages {
  /** The bar's accessible name */
  resize: string;
}

export const DEFAULT_SPLIT_MESSAGES: SplitMessages = { resize: 'Resize panes' };

export const SPLIT_TEXT_KEYS = { resize: 'splitter_resize_panes' } as const;
