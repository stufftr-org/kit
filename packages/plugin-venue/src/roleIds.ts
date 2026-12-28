/**
 * @stufftr/plugin-venue - The ids of venues in a role (`linkOnly`, e.g. where a beer was tasted), so
 * the post is found by the place also without a wiki page (ADR-0032): NIP-73's `i` tags with their
 * links, and a line of the text with the same links, which says the role and which ids are one venue's
 *
 *   ["i", "osm:node:1", "https://www.openstreetmap.org/node/1"]
 *   Tasted at: Fuga, Bratislava (https://www.openstreetmap.org/node/1)
 *
 * Never on a wiki page: there an `i` tag says what the page itself is about.
 */

import { type NamedRef, namedRef, refAddress } from '@stufftr/manifest/refValues';
import { placeIdUrl } from '@stufftr/map';
import type { PostField } from '@stufftr/plugins/types';
import { idParts, type VenueData, venueAt } from './core';
import { isOnWikiPage, venueIdentifiers } from './wikiEntity';

const shortName = (name?: string): string | undefined => name?.split(',')[0]?.trim() || undefined;

/** The venue's ids; of one that has none and no page, its point */
function idsOf(venue: VenueData): string[] {
  const ids = venueIdentifiers(venue);
  return ids.length === 0 && venue.geohash && !venue.wikiEntity ? [`geo:${venue.geohash}`] : ids;
}

/** An id's page; without brackets, which end a line's links */
const urlOf = (id: string, name?: string): string =>
  (placeIdUrl(id, { name: shortName(name) }) ?? '').replace(/\(/g, '%28').replace(/\)/g, '%29');

/** The `i` tags of one venue in the field's role */
export const roleTags = (venue: VenueData, field: PostField): [string, ...string[]][] =>
  isOnWikiPage(field) ? [] : idsOf(venue).map((id) => ['i', id, urlOf(id, venue.name)]);

/** A venue as the post's text names it: its name (else its id), with its ids' pages */
export function roleName(value: unknown): NamedRef | undefined {
  const venue = value as VenueData | null;
  if (!venue || typeof venue !== 'object') return undefined;
  const ids = idsOf(venue);
  const links = ids.map((id) => urlOf(id, venue.name)).filter(Boolean);
  const name = venue.name?.replace(/\s+/g, ' ').trim() || ids[0] || '';
  return name || links.length > 0 ? { name, links } : undefined;
}

/** A venue known by its ids: without a point unless that is its id */
function venueOfIds(ids: string[], name?: string): VenueData {
  const geohash = ids.find((id) => id.startsWith('geo:'))?.slice('geo:'.length);
  const at = geohash ? venueAt(geohash) : { geohash: '', lat: 0, lon: 0 };
  return { ...at, ...partsOf(ids), ...(name && !ids.includes(name) ? { name } : {}) };
}

const partsOf = (ids: string[]): Partial<VenueData> => Object.assign({}, ...ids.map(idParts));

/** The venues of a field in a role: `items` as the post's lines name them, with the ids of their links */
export function readRoleVenues(items: unknown[], tags: string[][]): unknown[] {
  const idsAt = (links: unknown): string[] =>
    tags.flatMap(([tag, id, url]) =>
      tag === 'i' && id && url && Array.isArray(links) && links.includes(url) ? [id] : []
    );
  return items.flatMap((item) => {
    // A venue as structured content keeps it
    if (!item || typeof item !== 'object' || !('externalIds' in item)) return item ? [item] : [];
    const ids = idsAt(item.externalIds);
    if (refAddress(item)) return [ids.length > 0 ? { ...item, ...partsOf(ids) } : item];
    const named = namedRef(item);
    return named ? [venueOfIds(ids, named.name)] : [];
  });
}

const PLACE_ID = /^(osm|gplace|gcid|geo):/;

/**
 * The venues of a field whose post has no line for them (a photo's): its page, and the event's place
 * ids. A field that writes a line takes none, as those may be another field's
 */
export function venuesOfTags(page: object | null, tags: string[][], field: PostField): unknown[] {
  const ids = field.mapTo.some(({ target }) => target === 'content')
    ? []
    : tags.flatMap(([tag, id = '']) => (tag === 'i' && PLACE_ID.test(id) ? [id] : []));
  if (page) return [{ ...page, ...partsOf(ids) }];
  return ids.length > 0 ? [venueOfIds(ids)] : [];
}
