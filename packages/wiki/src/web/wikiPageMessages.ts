/**
 * User-facing text of the wiki page's parts (`<str-wiki-header>`, `<str-wiki-links>`,
 * `<str-wiki-versions>`; #698). Apps can override any of it with each element's `messages`
 * property, e.g. from a translation library.
 */
export interface WikiPageMessages {
  loading: string;
  notFound: string;
  contributors: (count: number) => string;
  allVersions: (count: number) => string;
  /** In edit mode: start the edit from this version (an older one, or another author's) */
  editFromVersion: string;
  /** The heading's button that opens the page to edit with AI fill, and its dialog's title */
  enhance: string;
  enhanceHeading: string;
  /** A version an AI filled in parts of (ADR-0029) */
  aiDraft: string;
  /** Label of the row with links to external pages (OpenStreetMap, Google Maps, …) */
  links: string;
  /** Link text for an external page; `provider` is e.g. "OpenStreetMap" */
  externalLink: (provider: string) => string;
  /** Summary of the collapsed section with everything the page contains */
  allData: string;
  /** Infobox rows the post type has no field for (e.g. added in a newer version of it) */
  otherFields: string;
  tags: string;
  /** The article's raw source (Djot/Markdown) */
  source: string;
  /** Attribution line for data copied from a source (`source` tag), e.g. OpenStreetMap */
  sourceAttribution: (source: string) => string;
}

export const DEFAULT_WIKI_PAGE_MESSAGES: WikiPageMessages = {
  loading: 'Loading…',
  notFound: 'No entity found.',
  contributors: (count) => `${count} contributor(s)`,
  allVersions: (count) => `All versions (${count})`,
  editFromVersion: 'Edit from this version',
  enhance: 'Enhance with AI',
  enhanceHeading: 'Enhance this page',
  aiDraft: 'Drafted with AI, checked by the author',
  allData: 'All data',
  otherFields: 'Fields not in this post type',
  tags: 'Tags',
  source: 'Source',
  links: 'Links',
  externalLink: (provider) => `${provider} ↗`,
  sourceAttribution: (source) =>
    source === 'OpenStreetMap' ? '© OpenStreetMap contributors' : `Data from ${source}`,
};
