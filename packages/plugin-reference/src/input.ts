/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Links to events or pages (`e`, `a`, `r` tags) */
export const referenceInput: JsonSchema = {
  type: 'object',
  properties: {
    value: {
      anyOf: [
        {
          type: 'string',
        },
        {
          type: 'array',
          items: {
            type: 'string',
          },
        },
      ],
    },
    urlDedupeMode: {
      enum: ['exact', 'normalized', 'origin-path'],
    },
    enrichFrom: {
      type: 'string',
    },
  },
};
