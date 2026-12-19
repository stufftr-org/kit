/**
 * User-facing text of <str-combo>, with English defaults. Apps override any of it with its
 * `messages` property (e.g. translations).
 */
export interface ComboMessages {
  search: string;
  empty: string;
  clear: string;
  loading: string;
}

export const DEFAULT_COMBO_MESSAGES: ComboMessages = {
  search: 'Enter a Search Term',
  empty: 'The list is empty',
  clear: 'Clear Selection',
  loading: 'Loading',
};

export const COMBO_TEXT_KEYS = {
  search: 'combo_filter_search_placeholder',
  empty: 'combo_empty_message',
  clear: 'combo_clearItems_placeholder',
  loading: 'combo_loading',
} as const;
