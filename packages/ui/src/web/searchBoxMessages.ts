/**
 * User-facing text of <str-search-box>, with English defaults. Apps override any of it with its
 * `messages` property (e.g. translations).
 */
export interface SearchBoxMessages {
  /** The empty field, from what it finds: `['People', 'Manifests']` */
  placeholder: (finds: readonly string[]) => string;
  searching: string;
  nothingFound: string;
  /** A search failed; the reason follows */
  searchFailed: (reason: string) => string;
}

export const DEFAULT_SEARCH_BOX_MESSAGES: SearchBoxMessages = {
  placeholder: (finds) => ['Search', finds.join(', ')].filter(Boolean).join(': '),
  searching: 'Searching…',
  nothingFound: 'Nothing found',
  searchFailed: (reason) => `Search failed: ${reason}`,
};
