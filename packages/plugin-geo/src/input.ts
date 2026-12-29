/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** A place as a geohash (`g` tag) */
export const geoInput: JsonSchema = {
  type: 'object',
  description: 'A place picked on a map, stored as a geohash (`g` tag)',
  additionalProperties: false,
  properties: {
    value: {
      type: 'string',
    },
    precision: {
      description: "The geohash's length, 4-9 (default 6): how exactly the place is stored",
      type: 'integer',
      minimum: 4,
      maximum: 9,
    },
    defaultZoom: {
      description: "The map's zoom before a place is picked",
      type: 'number',
    },
    allowSearch: {
      description: 'true: a search for places by name above the map',
      type: 'boolean',
    },
  },
};
