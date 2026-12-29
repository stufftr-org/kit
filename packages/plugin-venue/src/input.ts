/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** A venue: a place, its name and links */
export const venueInput: JsonSchema = {
  type: 'object',
  description:
    'A venue: a place with its name, address and links, found on OpenStreetMap or Google',
  additionalProperties: false,
  properties: {
    value: {
      type: 'array',
      items: {
        type: 'object',
      },
    },
    precision: {
      description: "The geohash's length, 4-9 (default 6)",
      type: 'integer',
      minimum: 4,
      maximum: 9,
    },
    defaultZoom: {
      description: "The map's zoom before a place is picked",
      type: 'number',
    },
    providers: {
      description: "Where places are searched: `osm` (default); `google` with the app's Places key",
      type: 'array',
      items: {
        enum: ['osm', 'google'],
      },
    },
    levels: {
      description: 'What can be picked: `country`, `city`, `place` (default: exact places)',
      type: 'array',
      items: {
        enum: ['country', 'city', 'place'],
      },
    },
    searchFrom: {
      description:
        'The id of a text field naming the place, e.g. read from a file: while no place is picked, a button searches for it',
      type: 'string',
    },
    linkOnly: {
      description: "true: only the venue page's `a` tag and the venue's ids, without its point",
      type: 'boolean',
    },
    wikiEntity: {
      anyOf: [{ type: 'string' }, { type: 'object' }],
      description: "The venue pages' manifest: a registered id, a 30078: address or the manifest",
    },
  },
};
