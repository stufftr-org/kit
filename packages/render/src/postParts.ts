/**
 * The parts of a `StrPost` a manifest or the page can leave out (`hideParts`, Q18 and Q19 on
 * #698): its card's (`card` drops the whole frame, for a post drawn inside another page's layout)
 * and the composer's. The page's list wins over the manifest's, like `lockFilters`.
 */

export const POST_PARTS = [
  'card',
  'author',
  'private',
  'actions',
  'menu',
  'source',
  'manifest-note',
  'linked',
  'updates',
  'suggestions',
  'raw',
  'edit',
  'comments',
  'header',
  // The reply context, shown whenever `replyTo` is set (Q21)
  'reply',
  'format',
  'advanced',
] as const;

export type PostPart = (typeof POST_PARTS)[number];

/** The lists that may say what to hide, the page's first */
export interface HidePartsLists {
  /** A `StrPost` the page placed (its element property) */
  page?: readonly string[];
  /** The host state of the page drawing it (`/host/hideParts`) */
  host?: readonly string[];
  /** The manifest's (its `StrPost`'s props) */
  manifest?: readonly string[];
}

/** The parts hidden: the page's list, else the host's, else the manifest's */
export const hiddenParts = ({ page, host, manifest }: HidePartsLists): ReadonlySet<string> =>
  new Set(page ?? host ?? manifest ?? []);
