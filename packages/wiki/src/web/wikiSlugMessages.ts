/**
 * User-facing text of `<str-wiki-slug>` (`StrWikiSlug`, Q20 on #698): whether a new page's slug is
 * free, and the detail that tells two entities apart. Apps override any of it with the element's
 * `messages` property, e.g. from a translation library.
 */
export interface WikiSlugMessages {
  checkingSlug: string;
  slugFree: (dTag: string) => string;
  /** The slug is used by another entity: the user adds a detail */
  slugTaken: (dTag: string) => string;
  /** Too few relays answered to tell: publishing may add a version to another entity */
  slugUnknown: (dTag: string) => string;
  checkAgain: string;
  distinguishBy: string;
  /** Placeholder of the "distinguish by" input; `fieldLabels` are the fields that could tell entities apart */
  distinguishPlaceholder: (fieldLabels: string[]) => string;
}

export const DEFAULT_WIKI_SLUG_MESSAGES: WikiSlugMessages = {
  checkingSlug: 'Checking whether the slug is free…',
  slugFree: (dTag) => `✓ "${dTag}" is free`,
  slugTaken: (dTag) =>
    `"${dTag}" is already used by another entity. Add a detail that tells them apart:`,
  slugUnknown: (dTag) =>
    `Couldn't check whether "${dTag}" is free (too few relays answered). If it's taken, publishing adds a version to that entity.`,
  checkAgain: 'Check again',
  distinguishBy: 'Distinguish by',
  distinguishPlaceholder: (fieldLabels) =>
    fieldLabels.length > 0 ? `e.g. ${fieldLabels.join(', ')}` : 'A detail that tells them apart',
};
