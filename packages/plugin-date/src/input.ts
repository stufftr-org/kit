/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** A date or a time with its time zone */
export const dateInput: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    value: {
      type: 'object',
      properties: {
        start: {
          type: 'string',
        },
        end: {
          type: 'string',
        },
        tzid: {
          type: 'string',
        },
      },
    },
    precision: {
      enum: ['day', 'time'],
    },
    defaultNow: {
      type: 'boolean',
    },
  },
};
