/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Hashtags (`t` tags) */
export const hashtagInput: JsonSchema = {
  type: 'object',
  description: 'Hashtags (`t` tags)',
  additionalProperties: false,
  properties: {
    value: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
    suggestions: {
      description: 'Hashtags offered to pick',
      type: 'array',
      items: {
        type: 'string',
      },
    },
    autoExtract: {
      description: 'Default true: #hashtags in the `attachTo` text field are added',
      type: 'boolean',
    },
    extractFrom: {
      description:
        'Id of the text field whose #hashtags are added, for a field shown with its own input (without `attachTo`)',
      type: 'string',
    },
  },
};
