/** @stufftr/plugin-venue - A venue by one id, for what keeps only that (a list's item, ADR-0031) */

import { type IdentifiedPlace, placeIdOf, placeIdUrl, placeNames } from '@stufftr/map';
import type { ExternalId, FieldIds } from '@stufftr/plugins/types';
import { VENUE_ID_SCHEMES } from './idSchemes';

/** The venue's id and its page on its map; none for an area */
export function venueId(venue: IdentifiedPlace): ExternalId | undefined {
  const id = placeIdOf(venue);
  return id ? { id, url: placeIdUrl(id, { name: venue.name?.split(',')[0]?.trim() }) } : undefined;
}

/** What a place is called that has no known name, English defaults */
const UNNAMED = { google: 'Place on Google Maps' };

export const venueIds: FieldIds = {
  schemes: VENUE_ID_SCHEMES,
  of: (value) =>
    value && typeof value === 'object' ? venueId(value as IdentifiedPlace) : undefined,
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
