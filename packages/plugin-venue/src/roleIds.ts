/**
 * @stufftr/plugin-venue - The ids of venues in a role (`linkOnly`, e.g. where a beer was tasted), so
 * the post is found by the place also without a wiki page (ADR-0032)
 *
 *   ["i", "osm:node:1", "https://www.openstreetmap.org/node/1", "stufftr:tasting_at"]
 *   ["i", "gcid:123", "https://maps.google.com/?cid=123", "stufftr:tasting_at", "osm:node:1"]
 *
 * The fourth slot says whose id it is, the fifth of which of the field's venues: its page's address,
 * else its first id. Never on a wiki page: there an `i` tag says what the page itself is about.
 */

import { roleOfId } from '@stufftr/core/nostr/nip73';
import { NAMESPACE } from '@stufftr/manifest/nip78';
import {
  entityFromAddress,
  type NamedRef,
  namedRef,
  refAddress,
} from '@stufftr/manifest/refValues';
import { placeIdUrl } from '@stufftr/map';
import type { PostField } from '@stufftr/plugins/types';
import { idParts, pageAddress, type VenueData, venueAt } from './core';
import { isOnWikiPage, venueIdentifiers } from './wikiEntity';

const shortName = (name?: string): string | undefined => name?.split(',')[0]?.trim() || undefined;

/** The venue's ids; of one that has none and no page, its point */
function idsOf(venue: VenueData): string[] {
  const ids = venueIdentifiers(venue);
  return ids.length === 0 && venue.geohash && !venue.wikiEntity ? [`geo:${venue.geohash}`] : ids;
}

const urlOf = (id: string, name?: string): string =>
  placeIdUrl(id, { name: shortName(name) }) ?? '';

/** The `i` tags of one venue in the field's role */
export function roleTags(venue: VenueData, field: PostField): [string, ...string[]][] {
  if (isOnWikiPage(field)) return [];
  const [first = '', ...others] = idsOf(venue);
  if (!first) return [];
  const page = pageAddress(venue);
  const tag = (id: string, of: string): [string, ...string[]] => [
    'i',
    id,
    urlOf(id, venue.name),
    `${NAMESPACE}:${field.id}`,
    ...(of ? [of] : []),
  ];
  return [tag(first, page), ...others.map((id) => tag(id, page || first))];
}

/** A venue without a page as the post's text names it: its name, with its page on its map */
export function roleName(value: unknown): NamedRef | undefined {
  const venue = value as VenueData | null;
  if (!venue?.name) return undefined;
  const [id] = idsOf(venue);
  const url = id && urlOf(id, venue.name);
  return namedRef({ displayName: venue.name, externalIds: url ? [url] : [] });
}

/** The ids the tags give the field's venues, by what tells each apart (its page or first id) */
function roleGroups(tags: string[][], field: PostField): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const tag of tags) {
    const [, id = '', , , of] = tag;
    if (roleOfId(tag) !== field.id) continue;
    const key = of || id;
    groups.set(key, [...(groups.get(key) ?? []), id]);
  }
  return groups;
}

const partsOf = (ids: string[]): Partial<VenueData> => Object.assign({}, ...ids.map(idParts));

/** A venue known by its ids: without a point unless that is its id */
function venueOfIds(ids: string[], name?: string): VenueData {
  const geohash = ids.find((id) => id.startsWith('geo:'))?.slice('geo:'.length);
  const at = geohash ? venueAt(geohash) : { geohash: '', lat: 0, lon: 0 };
  return { ...at, ...partsOf(ids), ...(name ? { name } : {}) };
}

/**
 * The venues of a field in a role: `items` as the post's lines give them (pages by address, others
 * by name and link) with the ids its tags say, then those only the tags have
 */
export function readRoleVenues(items: unknown[], tags: string[][], field: PostField): unknown[] {
  const groups = roleGroups(tags, field);
  const take = (key: string | undefined): string[] => {
    const ids = (key && groups.get(key)) || [];
    if (key) groups.delete(key);
    return ids;
  };
  const read = items.flatMap((item) => {
    const page = refAddress(item);
    if (page) {
      const ids = take(page);
      return [ids.length > 0 ? { ...Object(item), ...partsOf(ids) } : item];
    }
    // A venue as structured content keeps it
    if ((item as VenueData | null)?.geohash) {
      take(idsOf(item as VenueData)[0]);
      return [item];
    }
    const named = namedRef(item);
    if (!named) return [];
    const { name, links } = named;
    return [
      venueOfIds(take([...groups.keys()].find((id) => links.includes(urlOf(id, name)))), name),
    ];
  });
  const others = [...groups].map(([key, ids]) =>
    refAddress(key) ? { ...entityFromAddress(key), ...partsOf(ids) } : venueOfIds(ids)
  );
  return [...read, ...others];
}
