/**
 * @stufftr/core/nostr - Tags: a tag's value (`tagValue`, `dTagOf`) and tag lists
 *
 * Two tags for the same thing can differ in how much they say: `["a", addr]` and
 * `["a", addr, "", "stufftr:venue"]` (the second with a relay slot and a marker).
 * A list keeps the one that says more.
 */

type Tag = readonly string[];

/** The value of the first tag named `name`, if there is one */
export const tagValue = (tags: readonly Tag[], name: string): string | undefined =>
  tags.find((tag) => tag[0] === name)?.[1];

/** An event's `d` tag (the identifier of an addressable event), if it has one */
export const dTagOf = (event: { readonly tags: readonly Tag[] }): string | undefined =>
  tagValue(event.tags, 'd');

/**
 * Tag values by name as a relay filter's keys: `{ t: 'punk', g: ['u2fk'] }` → `{ '#t': ['punk'],
 * '#g': ['u2fk'] }`; names without a value are left out
 */
export const tagFiltersOf = (tags: unknown): Record<`#${string}`, string[]> => {
  if (typeof tags !== 'object' || tags === null) return {};
  return Object.fromEntries(
    Object.entries(tags).flatMap(([name, value]) => {
      const values = [value].flat().filter((v): v is string => typeof v === 'string' && v !== '');
      return values.length > 0 ? [[`#${name.replace(/^#/, '')}`, values] as const] : [];
    })
  );
};

/**
 * True when `tag` says nothing `other` doesn't: same values, empty slots aside, and `other` is
 * longer. A `rating`'s third value names what else is rated: never the overall one again
 */
export const isCoveredBy = (tag: Tag, other: Tag): boolean =>
  tag[0] !== 'rating' &&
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
