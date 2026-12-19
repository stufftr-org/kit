/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Links to pages and Nostr references (`r`, `p`, `q`, `a` tags) */
export const referenceInput: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    // A URL or a NIP-21 URI per item (#651)
    value: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
    urlDedupeMode: {
      enum: ['exact', 'normalized', 'origin-path'],
    },
  },
};
