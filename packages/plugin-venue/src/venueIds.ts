/** @stufftr/plugin-venue - A venue by its ids, for what keeps only those (a list's item, ADR-0031, ADR-0032) */

import { entityFromAddress } from '@stufftr/manifest/refValues';
import type { Thing, ThingId } from '@stufftr/manifest/things';
import { placeIdOf, placeIdsOf, placeIdUrl, placeNames } from '@stufftr/map';
import type { FieldIds } from '@stufftr/plugins/types';
import { idParts, type VenueData, venueAt } from './core';
import { VENUE_ID_SCHEMES } from './idSchemes';

/**
 * The venue's ids, with their pages; of one that has none its point: as its field has it (not of one with
 * a page), or with `exact` the point itself, none for an area
 */
export function idsOfVenue(venue: VenueData, exact = false): ThingId[] {
  const known = placeIdsOf(venue);
  const area = venue.geohash && !venue.wikiEntity ? `geo:${venue.geohash}` : undefined;
  const point = known.length > 0 ? undefined : exact ? placeIdOf(venue) : area;
  const name = venue.name?.split(',')[0]?.trim();
  return (point ? [point] : known).map((id) => ({ id, url: placeIdUrl(id, { name }) }));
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
  of: (value, exact) =>
    value && typeof value === 'object' ? idsOfVenue(value as VenueData, exact) : [],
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
