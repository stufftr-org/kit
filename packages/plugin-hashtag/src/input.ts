/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Hashtags (`t` tags) */
export const hashtagInput: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    value: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
    suggestions: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
    autoExtract: {
      type: 'boolean',
    },
  },
};
