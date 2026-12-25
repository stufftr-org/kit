/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** A date or a time with its time zone */
export const dateInput: JsonSchema = {
  type: 'object',
  description: 'A date, or a time with its time zone, with an optional end',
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
      description: '`day` (default): a calendar date; `time`: a time with its time zone',
      enum: ['day', 'time'],
    },
    defaultNow: {
      description:
        'true: left empty, the value is the time of publishing (an edit keeps the value it opened with)',
      type: 'boolean',
    },
  },
};
