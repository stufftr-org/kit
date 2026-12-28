/**
 * @stufftr/manifest/listFilters - The relay tag filters of a list of posts (`StrFeed`,
 * `StrAgenda`, `StrAggregate`, #696): which posts it lists, as props.
 *
 * - `postType`: a post type's manifest address (`30078:<pubkey>:stufftr:<id>`): its posts carry
 *   the manifest's label (`["l", "<id>", "stufftr"]`), so relays filter by `#l`;
 * - `manifests`: manifest ids, the same way (posts made with any of them);
 * - `links`: what the posts link to, any of them: addresses (`#a`), event ids (`#e`) or other
 *   identifiers (NIP-73 `i` values, an entity page's links; web links also as `#r`); one relay filter per kind of link
 *   (`listLinkFilters`), so a post linking any of them is found;
 * - `tags`: tag values by tag name (`{ "t": "punk" }`).
 *
 * Relays may not filter by every tag: `matchesList` checks an event on the client too.
 */

import { isEventId } from '@stufftr/core/helpers/hex';
import { isWebUrl } from '@stufftr/core/helpers/url';
import { addressParts } from '@stufftr/core/nostr/address';
import { tagFiltersOf } from '@stufftr/core/nostr/tags';
import { eventUsesManifest, parseManifestATag, parseManifestDTag } from './nip78';

/** A list's source, as props give it (values from state aren't checked: anything else is ignored) */
export interface ListSource {
  /** A post type's manifest address */
  postType?: unknown;
  /** Manifest ids */
  manifests?: unknown;
  /** Addresses, event ids or `i` values */
  links?: unknown;
  /** Tag values by tag name */
  tags?: unknown;
}

/** A post type's manifest id, from its address; undefined when it isn't one */
export const postTypeId = (address: string): string | undefined => {
  const dTag = parseManifestATag(address)?.dTag;
  return dTag ? parseManifestDTag(dTag) : undefined;
};

/** A value as its non-empty strings: one string, or the strings of a list */
export const strings = (value: unknown): string[] =>
  [value].flat().filter((v): v is string => typeof v === 'string' && v !== '');

/**
 * The manifest ids a list's posts are made with: `postType`'s and `manifests`. A post type that
 * isn't an address stays as it is, so it finds nothing rather than everything
 */
export const listManifests = (source: ListSource): string[] => [
  ...new Set([
    ...strings(source.postType).map((address) => postTypeId(address) ?? address),
    ...strings(source.manifests),
  ]),
];

/** The tag filters (`{ "#t": [...] }`) of a list's source, without its links (`listLinkFilters`) */
export function listTagFilters(source: ListSource): Record<`#${string}`, string[]> {
  const filters: Record<`#${string}`, string[]> = { ...tagFiltersOf(source.tags) };
  const manifests = listManifests(source);
  if (manifests.length > 0) filters['#l'] = manifests;
  return filters;
}

/** The tag a link is written with: `a` (an address), `e` (an event id), else `i` (NIP-73) */
export const linkTag = (link: string): 'a' | 'e' | 'i' =>
  addressParts(link) ? 'a' : isEventId(link) ? 'e' : 'i';

/** Values in one relay filter at most */
const LINK_BATCH = 50;

/**
 * The relay filters of a list's links, any of which a post may match: one per kind of link
 * (`#a`, `#e`, `#i`, and `#r` for web links: a manifest may map a link to `i` or `r`), each with at most 50 values; none without links. A list asks for its
 * posts once per filter, with its other filters in each
 */
export function listLinkFilters(source: ListSource): Record<`#${string}`, string[]>[] {
  const links = [...new Set(strings(source.links))];
  return (['a', 'e', 'i', 'r'] as const).flatMap((tag) => {
    const values = links.filter((link) => (tag === 'r' ? isWebUrl(link) : linkTag(link) === tag));
    return Array.from({ length: Math.ceil(values.length / LINK_BATCH) }, (_, i) => ({
      [`#${tag}`]: values.slice(i * LINK_BATCH, (i + 1) * LINK_BATCH),
    }));
  });
}

/**
 * A list element's relay filters (`tagFilters`, `linkFilters`) for its source, as a feed, a
 * gallery and an agenda take them; none when the source names nothing (the element's own default)
 */
export function listElementFilters(source: ListSource): {
  tagFilters?: Record<`#${string}`, string[]>;
  linkFilters?: Record<`#${string}`, string[]>[];
} {
  if (!Object.values(source).some((value) => value !== undefined)) return {};
  return { tagFilters: listTagFilters(source), linkFilters: listLinkFilters(source) };
}

/** Whether an event is one of a list's posts (relays may ignore a tag filter) */
export function matchesList(event: { tags: readonly string[][] }, source: ListSource): boolean {
  const manifests = listManifests(source);
  if (manifests.length > 0 && !manifests.some((m) => eventUsesManifest(event.tags, m)))
    return false;
  for (const [name, values] of Object.entries(tagFiltersOf(source.tags))) {
    const tag = name.slice(1);
    if (!event.tags.some((t) => t[0] === tag && values.includes(t[1] ?? ''))) return false;
  }
  const links = strings(source.links);
  return (
    links.length === 0 ||
    event.tags.some((t) => ['a', 'e', 'i', 'r'].includes(t[0] ?? '') && links.includes(t[1] ?? ''))
  );
}
