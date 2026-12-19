/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** A venue: a place, its name and links */
export const venueInput: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    value: {
      type: 'array',
      items: {
        type: 'object',
      },
    },
    precision: {
      type: 'integer',
      minimum: 4,
      maximum: 9,
    },
    defaultZoom: {
      type: 'number',
    },
    providers: {
      type: 'array',
      items: {
        enum: ['osm', 'google'],
      },
    },
    levels: {
      type: 'array',
      items: {
        enum: ['country', 'city', 'place'],
      },
    },
    linkOnly: {
      type: 'boolean',
    },
    wikiEntity: {
      anyOf: [{ type: 'string' }, { type: 'object' }],
      description: "The venue pages' manifest: a registered id, a 30078: address or the manifest",
    },
  },
};
