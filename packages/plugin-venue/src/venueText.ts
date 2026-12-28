/**
 * @stufftr/plugin-venue - A venue as text in an update comment (ADR-0030): its name with its
 * OpenStreetMap link, its point (NIP-73 `geo:<geohash>`), its other ids and its wiki page
 */

import { decodeNaddr, encodeNaddr } from '@stufftr/core/nostr/nip19';
import { itemOfText, textOfItem } from '@stufftr/manifest/itemText';
import { entityFromAddress } from '@stufftr/manifest/refValues';
import { osmIdentifier, osmUrl, placeIdsOf } from '@stufftr/map';
import type { PostField } from '@stufftr/plugins/types';
import { pageAddress, type VenueData, venueFromTags, venueTags } from './core';

const OSM_LINK = /^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/(\d+)$/;

export function venueText(value: unknown, field: PostField): string {
  if (!value || typeof value !== 'object') return '';
  const venue = value as VenueData;
  const page = encodeNaddr(pageAddress(venue));
  const osm = venue.osmType && venue.osmId ? osmUrl(venue.osmType, venue.osmId) : undefined;
  const tagged = venueTags(venue, field).flatMap(([name, id = '']) => (name === 'i' ? [id] : []));
  const others = [...placeIdsOf(venue), ...tagged].filter((id) => !/^(osm|geo):/.test(id));
  return textOfItem({
    name: venue.name ?? '',
    ids: [
      ...(osm ? [osm] : []),
      ...(venue.geohash && venue.level !== 'country' ? [`geo:${venue.geohash}`] : []),
      ...others,
      ...(page ? [`nostr:${page}`] : []),
    ],
  });
}

const tagOfId = (id: string): string[] => {
  const [, type, osmId] = id.match(OSM_LINK) ?? [];
  if (type && osmId) return ['i', osmIdentifier(type, osmId)];
  return id.startsWith('geo:') ? ['g', id.slice('geo:'.length).toLowerCase()] : ['i', id];
};

/** The venue of a text; only its name when it has no point or id; undefined for no text */
export function venueOfText(text: string, field: PostField): VenueData | undefined {
  const { name, ids } = itemOfText(text);
  const page = ids.find((id) => id.startsWith('nostr:'));
  const address = page ? decodeNaddr(page.slice('nostr:'.length)) : undefined;
  const tags = [...ids.filter((id) => id !== page).map(tagOfId), ['location', name]];
  const venue = venueFromTags(tags, field) ?? { geohash: '', lat: 0, lon: 0, name };
  if (!name && !venue.geohash && !venue.osmId && !address) return undefined;
  return address?.startsWith('30818:')
    ? { ...venue, wikiEntity: entityFromAddress(address).wikiEntity }
    : venue;
}
