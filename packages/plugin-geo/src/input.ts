/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** A place as a geohash (`g` tag) */
export const geoInput: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    value: {
      type: 'string',
    },
    precision: {
      type: 'integer',
      minimum: 4,
      maximum: 9,
    },
    defaultZoom: {
      type: 'number',
    },
    allowSearch: {
      type: 'boolean',
    },
  },
};
