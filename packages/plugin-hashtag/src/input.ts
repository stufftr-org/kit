/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Hashtags (`t` tags) */
export const hashtagInput: JsonSchema = {
  type: 'object',
  properties: {
    value: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
    maxTags: {
      type: 'integer',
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
    autoExtractFrom: {
      type: 'string',
      description: 'The field whose text the hashtags come from',
    },
  },
};
