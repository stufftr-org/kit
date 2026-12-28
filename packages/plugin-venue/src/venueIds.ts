/** @stufftr/plugin-venue - A venue by its ids, for what keeps only those (a list's item, ADR-0031, ADR-0032) */

import { entityFromAddress } from '@stufftr/manifest/refValues';
import type { Thing, ThingId } from '@stufftr/manifest/things';
import { type IdentifiedPlace, placeIdOf, placeIdsOf, placeIdUrl, placeNames } from '@stufftr/map';
import type { ExternalId, FieldIds } from '@stufftr/plugins/types';
import { idParts, type VenueData, venueAt } from './core';
import { VENUE_ID_SCHEMES } from './idSchemes';

/** The venue's id, its page on its map and its other ids; none for an area */
export function venueId(venue: IdentifiedPlace): ExternalId | undefined {
  const id = placeIdOf(venue);
  if (!id) return undefined;
  const name = venue.name?.split(',')[0]?.trim();
  const url = placeIdUrl(id, { name });
  const others = placeIdsOf(venue)
    .slice(1)
    .map((other) => ({ id: other, url: placeIdUrl(other, { name }) }));
  return { id, url, ...(others.length > 0 ? { others } : {}) };
}

/** The venue's ids, with their pages; of one that has none and no page, its point as its field has it */
function venueThingIds(venue: VenueData): ThingId[] {
  const ids = placeIdsOf(venue);
  const point = ids.length === 0 && venue.geohash && !venue.wikiEntity;
  const name = venue.name?.split(',')[0]?.trim();
  return (point ? [`geo:${venue.geohash}`] : ids).map((id) => ({
    id,
    url: placeIdUrl(id, { name }),
  }));
}

/** A venue known by its ids: without a point unless that is its id; undefined for only a page */
function venueOfThing({ ids, name, page }: Thing): VenueData | undefined {
  if (page && ids.length === 0) return undefined;
  const geohash = ids.find(({ id }) => id.startsWith('geo:'))?.id.slice('geo:'.length);
  return {
    ...(geohash ? venueAt(geohash) : { geohash: '', lat: 0, lon: 0 }),
    ...Object.assign({}, ...ids.map(({ id }) => idParts(id))),
    ...(name && !ids.some(({ id }) => id === name) ? { name } : {}),
    ...(page ? { wikiEntity: entityFromAddress(page).wikiEntity } : {}),
  };
}

/** What a place is called that has no known name, English defaults */
const UNNAMED = { google: 'Place on Google Maps' };

export const venueIds: FieldIds = {
  schemes: VENUE_ID_SCHEMES,
  of: (value) =>
    value && typeof value === 'object' ? venueId(value as IdentifiedPlace) : undefined,
  all: (value) => (value && typeof value === 'object' ? venueThingIds(value as VenueData) : []),
  from: venueOfThing,
  // The page is worked out from the id: the link beside it may be a stranger's
  describe: async (ids) => {
    const names = await placeNames(ids);
    return new Map(
      ids.map(({ id }) => [
        id,
        {
          title: names.get(id) ?? (/^g(cid|place):/.test(id) ? UNNAMED.google : undefined),
          url: placeIdUrl(id),
        },
      ])
    );
  },
};
