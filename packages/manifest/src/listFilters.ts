/**
 * @stufftr/manifest/listFilters - The relay tag filters of a list of posts (`StrFeed`,
 * `StrAgenda`, `StrAggregate`, #696): format 2's `view.sections` keys as props.
 *
 * - `postType`: a post type's manifest address (`30078:<pubkey>:stufftr:<id>`): its posts carry
 *   the manifest's label (`["l", "<id>", "stufftr"]`), so relays filter by `#l`;
 * - `manifests`: manifest ids, the same way (posts made with any of them);
 * - `links`: addresses or ids the posts link to (`#a`, an entity page's posts);
 * - `tags`: tag values by tag name (`{ "t": "punk" }`).
 *
 * Relays may not filter by every tag: `matchesList` checks an event on the client too.
 */

import { tagFiltersOf } from '@stufftr/core/nostr/tags';
import { eventUsesManifest, parseManifestATag, parseManifestDTag } from './nip78';

/** A list's source, as props give it (values from state aren't checked: anything else is ignored) */
export interface ListSource {
  /** A post type's manifest address */
  postType?: unknown;
  /** Manifest ids */
  manifests?: unknown;
  /** Addresses or event ids */
  links?: unknown;
  /** Tag values by tag name */
  tags?: unknown;
}

/** A post type's manifest id, from its address; undefined when it isn't one */
export const postTypeId = (address: string): string | undefined => {
  const dTag = parseManifestATag(address)?.dTag;
  return dTag ? parseManifestDTag(dTag) : undefined;
};

const strings = (value: unknown): string[] =>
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

/** The tag filters (`{ "#t": [...] }`) of a list's source; links are `#a` (addresses) or `#e` */
export function listTagFilters(source: ListSource): Record<`#${string}`, string[]> {
  const filters: Record<`#${string}`, string[]> = { ...tagFiltersOf(source.tags) };
  const manifests = listManifests(source);
  if (manifests.length > 0) filters['#l'] = manifests;
  const links = strings(source.links);
  const addresses = links.filter((link) => link.includes(':'));
  const ids = links.filter((link) => !link.includes(':'));
  if (addresses.length > 0) filters['#a'] = [...(filters['#a'] ?? []), ...addresses];
  if (ids.length > 0) filters['#e'] = [...(filters['#e'] ?? []), ...ids];
  return filters;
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
    event.tags.some((t) => (t[0] === 'a' || t[0] === 'e') && links.includes(t[1] ?? ''))
  );
}
