/**
 * @stufftr/core/nostr - Tag lists
 *
 * Two tags for the same thing can differ in how much they say: `["a", addr]` and
 * `["a", addr, "", "stufftr:venue"]` (the second with a relay slot and a marker).
 * A list keeps the one that says more.
 */

type Tag = readonly string[];

/** True when `tag` says nothing `other` doesn't: same values, empty slots aside, and `other` is longer */
export const isCoveredBy = (tag: Tag, other: Tag): boolean =>
  other.length > tag.length &&
  tag.every((value, i) => value === other[i] || (i > 1 && value === ''));

/** The tags without exact duplicates and without tags another one covers, in their order */
export const dedupeTags = <T extends Tag>(tags: readonly T[]): T[] => {
  const seen = new Set<string>();
  return tags.filter((tag) => {
    const key = JSON.stringify(tag);
    if (seen.has(key) || tags.some((other) => isCoveredBy(tag, other))) return false;
    seen.add(key);
    return true;
  });
};
