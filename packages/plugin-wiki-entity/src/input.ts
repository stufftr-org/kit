/** The field's contract (#559): its value and its static input (options), as JSON Schema */

import type { JsonSchema } from '@stufftr/plugins/types';

/** Wiki pages (NIP-54 entities) picked by name */
export const wikiEntityInput: JsonSchema = {
  type: 'object',
  properties: {
    value: {
      anyOf: [
        {
          type: 'object',
        },
        {
          type: 'array',
          items: {
            type: 'object',
          },
        },
      ],
    },
    entityManifest: {
      anyOf: [
        {
          type: 'string',
        },
        {
          type: 'object',
        },
      ],
      description: 'A registered id, a 30078: address or the manifest',
    },
    relays: {
      type: 'array',
      items: {
        type: 'string',
      },
    },
    minSearchLength: {
      type: 'integer',
    },
    emitExtraTags: {
      type: 'boolean',
    },
    multiple: {
      type: 'boolean',
    },
  },
};
